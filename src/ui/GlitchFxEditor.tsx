// Editor for the Hydra-style glitch chain. Two uses:
//   surface = the Hydra 故障纹理 material (scene/hydraMaterial.ts), drawn on the part itself — Material → Style
//   otherwise = the Glitch 故障画面 screen effect (scene/glitchFx.ts) — Garden Effect, Lab Screen effect. Laid out as the chain runs: Look (presets) → Source → Cut → Drag → Blocks → Color →
// Texture → Time. Core sliders stay open; the rest sit in More folds that say when something inside is changed.
import { ColorPicker, Choice, More, Slider, changed, pct } from "./controls";
import { GLITCH_FX_DEFAULT, HYDRA_MATERIAL_DEFAULT, type GlitchFxSpec } from "../plant/spec";
import { GLITCH_FX_PRESETS } from "../scene/glitchFx";
import { HYDRA_PRESETS } from "../scene/hydraMaterial";

const f2 = (v: number) => v.toFixed(2);
const int = (v: number) => String(Math.round(v));
export function GlitchFxEditor({ g, set, surface = false }: { g: GlitchFxSpec; set: (patch: Partial<GlitchFxSpec>) => void; surface?: boolean }) {
  const base = surface ? HYDRA_MATERIAL_DEFAULT : GLITCH_FX_DEFAULT;
  const presets = surface ? HYDRA_PRESETS : GLITCH_FX_PRESETS;
  const diff = (g: GlitchFxSpec, keys: (keyof GlitchFxSpec)[]) => keys.filter((k) => JSON.stringify(g[k]) !== JSON.stringify(base[k])).length;
  const S = (key: keyof GlitchFxSpec, label: string, min: number, max: number, step: number, format: (v: number) => string = f2) => (
    <Slider label={label} value={g[key] as number} min={min} max={max} step={step} format={format} onChange={(v) => set({ [key]: v })} />
  );
  const pal = g.palette;
  return (
    <>
      <p className="hint">
        {surface
          ? "A glitch texture drawn on the part itself, in its own across × along: rows run from base to tip. Start from a look, then change any stage."
          : "A broken-video look over the whole picture: cut, dragged and blocked, then flattened to a few colors with fine stripes. Start from a look, then change any stage."}
      </p>
      <div className="glitch-presets">
        {presets.map((p) => (
          <button key={p.name} type="button" className="ghost glitch-preset" onClick={() => set({ ...p.spec, seed: g.seed })} title={p.name}>
            <span className="glitch-swatch" style={{ background: `linear-gradient(90deg, ${p.spec.palette.join(", ")})` }} />
            {p.name}
          </button>
        ))}
      </div>

      <div className="glitch-stage">1 · Source 来源</div>
      <Choice
        label="Source 来源"
        value={g.source}
        onChange={(source) => set({ source, mix: source === "scene" ? 0 : g.mix })}
        options={[
          { value: "scene", label: surface ? "Light only 只用光影" : "3D only 只用画面" },
          { value: "noise", label: "Noise 噪声" },
          { value: "osc", label: "Bands 条纹" },
          { value: "voronoi", label: "Cells 细胞" },
        ]}
      />
      {g.source !== "scene" && (
        <>
          {S("mix", surface ? "Light ↔ pattern 光影↔图案" : "3D ↔ pattern 画面↔图案", 0, 1, 0.01, pct)}
          {S("genScale", "Pattern size 图案密度", 0.5, 20, 0.1, (v) => v.toFixed(1))}
        </>
      )}
      {S("warp", "Warp 扭曲", 0, 1, 0.01, pct)}
      <More id="gfx-source" note={changed(diff(g, ["warpScale", "flow", "repeatX", "repeatY"]))}>
        {S("warpScale", "Warp size 扭曲密度", 0.5, 12, 0.1, (v) => v.toFixed(1))}
        {S("flow", "Flow 流动", 0, 2, 0.01)}
        {S("repeatX", "Repeat X 横向重复", 1, 8, 1, int)}
        {S("repeatY", "Repeat Y 纵向重复", 1, 8, 1, int)}
      </More>

      <div className="glitch-stage">2 · Cut 切块</div>
      {S("blocks", "Moved blocks 错位块", 0, 1, 0.01, pct)}
      {S("shift", "Shift 错位距离", 0, 0.5, 0.005)}
      <More id="gfx-cut" note={changed(diff(g, ["cols", "rows", "steps", "step"]))}>
        {S("cols", "Columns 列数", 1, 12, 1, int)}
        {S("rows", "Rows 行数", 1, 24, 1, int)}
        {S("steps", "Thin bands 细条数", 1, 80, 1, int)}
        {S("step", "Band step 细条错位", 0, 0.4, 0.005)}
      </More>

      <div className="glitch-stage">3 · Drag 拖影</div>
      {S("drag", "Dragged rows 拖影行", 0, 1, 0.01, pct)}
      <More id="gfx-drag" note={changed(diff(g, ["cellsX", "cellsY"]))}>
        {S("cellsX", "Cells across 横向格数", 1, 240, 1, int)}
        {S("cellsY", "Cells down 纵向格数", 1, 400, 1, int)}
        <p className="hint">Few across + many down = long horizontal bars. Many across + few down = tall smears.</p>
      </More>

      <div className="glitch-stage">4 · Blocks 马赛克</div>
      {S("blocky", "Blocks 马赛克块", 0, 1, 0.01, pct)}
      {S("blockPx", surface ? "Block size 块大小" : "Block size 块大小 px", 2, 96, 1, int)}
      {surface && <p className="hint">Blocks 100% with a small size = pixel-sharp edges everywhere.</p>}

      <div className="glitch-stage">5 · Color 颜色</div>
      <div className="ramp-preview" style={{ background: `linear-gradient(90deg, ${pal.join(", ")})` }} />
      {pal.map((c, i) => (
        <ColorPicker key={i} label={`Color 颜色 ${i + 1}`} value={c} onChange={(v) => set({ palette: pal.map((x, k) => (k === i ? v : x)) })} />
      ))}
      <div className="glitch-row">
        <button type="button" className="ghost" disabled={pal.length >= 6} onClick={() => set({ palette: [...pal, pal[pal.length - 1]], levels: Math.max(g.levels, pal.length + 1) })}>+ Color 加色</button>
        <button type="button" className="ghost" disabled={pal.length <= 2} onClick={() => set({ palette: pal.slice(0, -1) })}>− Color 减色</button>
        <button type="button" className="ghost" onClick={() => set({ palette: [...pal].reverse() })}>Flip 反转</button>
      </div>
      {S("levels", "Levels 色阶", 2, 8, 1, int)}
      {S("contrast", "Contrast 对比度", 0.3, 4, 0.05)}
      <More id="gfx-color" note={changed(diff(g, ["offset", "invert", "dither"]))}>
        {S("offset", "Offset 偏移", -0.5, 0.5, 0.01)}
        <Choice label="Invert 反相" value={g.invert ? "on" : "off"} onChange={(v) => set({ invert: v === "on" })} options={[{ value: "off", label: "Off 关" }, { value: "on", label: "On 开" }]} />
        {S("dither", "Dither 抖动点", 0, 1, 0.01, pct)}
      </More>

      <div className="glitch-stage">6 · Texture 纹理</div>
      {S("stripes", "Stripes 细竖线", 0, 1, 0.01, pct)}
      {S("grain", "Grain 颗粒", 0, 1, 0.01, pct)}
      <More id="gfx-texture" note={changed(diff(g, ["stripeWidth", "stripeFrom", "stripeColor"]))}>
        {S("stripeWidth", surface ? "Stripe width 线宽" : "Stripe width 线宽 px", 1, 8, 1, int)}
        {S("stripeFrom", "Stripes from level 从第几阶起", 0, 7, 1, int)}
        <ColorPicker label="Stripe color 线色" value={g.stripeColor} onChange={(stripeColor) => set({ stripeColor })} />
      </More>

      <div className="glitch-stage">7 · Time 时间</div>
      {S("fps", "Jumps / sec 每秒跳变", 0, 30, 1, int)}
      {!surface && (
        <>
          {S("feedback", "Trails 残影", 0, 0.95, 0.01, pct)}
          <More id="gfx-time" note={changed(diff(g, ["drift"]))}>
            {S("drift", "Trail drift 残影漂移", -2, 2, 0.05)}
          </More>
        </>
      )}
      <div className="glitch-row">
        <button type="button" className="ghost" onClick={() => set({ seed: Math.floor(Math.random() * 1000) + 1 })}>New layout 换一种切法</button>
        <button type="button" className="ghost" onClick={() => set({ ...base })}>Reset 重置</button>
      </div>
      <p className="hint">
        {surface
          ? "A still texture. To make it move (flow + rows jumping), pick Motion → Pattern 图案流动."
          : "Jumps 0 = frozen: a still frame you can save or use as a texture."}
      </p>
    </>
  );
}
