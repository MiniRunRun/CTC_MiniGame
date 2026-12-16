// Recipe 配方 panel of a Lab layer (A or B), Phase 1 of docs/STYLE_PATTERN_REFACTOR_PLAN.md: the Style shown as
// Material + Effects + Layers (recipe/recipe.ts). It reads and writes the same MaterialSpec fields as before, so
// nothing draws differently (checked with tools/visual: 0 px). Each part's settings stay in the editor below
// (MaterialEditor, with its own Style picker hidden): this panel is the map, plus the Effects and Field controls the
// Lab had no place for (they existed only in the player's Styling).
import type { MaterialSpec, PatternLayer } from "../plant/spec";
import { LAYER_DEFAULT, MAX_LAYERS, PAINT_FILM_DEFAULT, WEAR_DEFAULT, brushLayer, strokeSeed } from "../plant/spec";
import { Choice, ColorPicker, More, Slider, changed, pct } from "../ui/controls";
import { PatternPicker, TslControls } from "../ui/PatternPicker";
import { TSL } from "../scene/tslTextures";
import { isSurfacePattern } from "../scene/patterns";
import { LookControls, PaintFilmControls } from "../ui/MaterialEditors";
import { FIELD_DEFAULT, FIELD_TYPES, type FieldType } from "../scene/field";
import { LOOKS, LOOK_LABEL, MATERIALS, MATERIAL_LABEL, chooseLook, chooseMaterial, lookOf, materialOf, takesEffects, takesField, takesLayers, takesPattern } from "../recipe/recipe";
import type { LookType } from "../scene/look";

const FIELD_LABEL: Record<FieldType, string> = { noise: "Noise 噪声", wave: "Wave 波纹", cells: "Cells 细胞", veins: "Veins 脉络" };

export function RecipeEditor({ m, set, latest }: { m: MaterialSpec; set: (p: Partial<MaterialSpec>) => void; latest: () => MaterialSpec }) {
  const mat = materialOf(m.type), look = lookOf(m.type);
  const effects = takesEffects(mat);
  const f = m.field;
  const setField = (p: Partial<NonNullable<MaterialSpec["field"]>>) => set({ field: { ...(latest().field ?? FIELD_DEFAULT), ...p } });
  const nEffects = (look ? 1 : 0) + [m.edgeFade, m.outline, m.grain, m.glitchFx, m.lightMap].filter((v) => (v ?? 0) > 0).length + ((m.saturation ?? 1) !== 1 ? 1 : 0) + ((m.contrast ?? 1) !== 1 ? 1 : 0);
  const nLayers = (takesPattern(mat) && m.pattern.type !== "none" ? 1 : 0) + (takesField(mat) && f ? 1 : 0);
  return (
    <div className="recipe">
      <span className="ctl-label group-title">Build 构成 <span className="dim">Material 材质 + Pattern layers 图案图层 + Effects 效果</span></span>
      <Choice label="Material 材质 (how it is lit and drawn)" value={mat} onChange={(x) => set(chooseMaterial(latest(), x))} options={MATERIALS.map((x) => ({ value: x, label: MATERIAL_LABEL[x] }))} />
      {!effects && mat !== "pearl" && <p className="hint">{MATERIAL_LABEL[mat]} is its own shader: kept whole so it looks exactly as before. Its settings are below; Pattern layers go over its finished color; Effects work on Natural.</p>}
      {takesLayers(mat) && <PatternLayers paintOk={effects && m.type !== "paint"} layers={m.layers ?? []} first={takesPattern(mat) ? 3 : takesField(mat) ? 2 : 1} set={(layers) => set({ layers: layers.length ? layers : undefined })} latest={() => latest().layers ?? []} />}

      <More id="recipe-effects" label="Effects 效果" note={effects ? changed(nEffects) : "Natural only 仅写实"}>
        {effects ? (
          <>
            <Choice<LookType | "none"> label="Look 画风" value={look ?? "none"} onChange={(x) => set(chooseLook(latest(), x === "none" ? null : x))}
              options={[{ value: "none", label: "None 无" }, ...LOOKS.map((x) => ({ value: x, label: LOOK_LABEL[x] }))]} />
            {look && <LookControls type={look} l={m.look} set={(patch) => set({ look: { ...latest().look, ...patch } })} paint={m.paint} setPaint={(patch) => set({ paint: { ...PAINT_FILM_DEFAULT, ...latest().paint, ...patch } })} />}
            <span className="ctl-label group-title">Edge 边缘</span>
            <Slider label="Edge fade 边缘透明" value={m.edgeFade ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(edgeFade) => set({ edgeFade })} />
            <Slider label="Outline 描边" value={m.outline ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(outline) => set({ outline })} />
            <Slider label="Grain 颗粒" value={m.grain ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
            <Slider label="Glitch 故障" value={m.glitchFx ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(glitchFx) => set({ glitchFx })} />
            <span className="ctl-label group-title">Color 颜色</span>
            <Slider label="Saturation 饱和度" value={m.saturation ?? 1} min={0} max={2} step={0.01} format={pct} onChange={(saturation) => set({ saturation })} />
            <Slider label="Contrast 对比" value={m.contrast ?? 1} min={0} max={2} step={0.01} format={pct} onChange={(contrast) => set({ contrast })} />
            <Slider label="Light map 明暗映射" value={m.lightMap ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(lightMap) => set({ lightMap })} />
            {(m.lightMap ?? 0) > 0 && <Choice label="Light map colors 映射颜色" value={m.mapColors ?? "own"} onChange={(mapColors) => set({ mapColors })} options={[{ value: "own", label: "Own 自身" }, { value: "heat", label: "Heat 热感" }]} />}
            <Slider label="Wear 自然痕迹" value={m.wear ?? WEAR_DEFAULT} min={0} max={1} step={0.01} format={pct} onChange={(wear) => set({ wear })} />
            <p className="hint">Wear shows only with no Pattern, Field, Image, Metal or Glass (as before). Effects run in a fixed order: changing it would change the picture.</p>
          </>
        ) : (
          <p className="hint">The looks and Edge / Color effects are written for the Natural material. On {MATERIAL_LABEL[mat]} they would need new code, so they are not offered.</p>
        )}
      </More>

      <More id="recipe-layers" label="Pattern & Field 图案 · 图案场 (under the layers 图层下面)" note={changed(nLayers)}>
        {takesPattern(mat) && (
          <div className="layer-line">
            <span className="ctl-label">1 · Pattern 图案: {m.pattern.type === "none" ? "off 关" : m.pattern.type}</span>
            <p className="hint">Edit it in Pattern 图案 below.</p>
          </div>
        )}
        {takesField(mat) ? (
          <div className="layer-line">
            <Choice<FieldType | "off"> label={`${takesPattern(mat) ? "2" : "1"} · Field 图案场`} value={f ? f.type : "off"} onChange={(x) => set({ field: x === "off" ? undefined : { ...(latest().field ?? FIELD_DEFAULT), type: x } })}
              options={[{ value: "off", label: "Off 关" }, ...FIELD_TYPES.map((x) => ({ value: x, label: FIELD_LABEL[x] }))]} />
            {f && (
              <>
                <Slider label="Scale 大小" value={f.scale} min={1} max={16} step={0.1} format={(v) => v.toFixed(1)} onChange={(scale) => setField({ scale })} />
                <Slider label="Shape 形状" value={f.shape} min={0} max={1} step={0.01} format={pct} onChange={(shape) => setField({ shape })} />
                <Slider label="Distort 扭曲" value={f.distort} min={0} max={1} step={0.01} format={pct} onChange={(distort) => setField({ distort })} />
                <Slider label="Coverage 覆盖" value={f.coverage} min={0} max={1} step={0.01} format={pct} onChange={(coverage) => setField({ coverage })} />
                <Slider label="Softness 柔和" value={f.softness} min={0} max={1} step={0.01} format={pct} onChange={(softness) => setField({ softness })} />
                <Slider label="Color 颜色" value={f.color} min={0} max={1} step={0.01} format={pct} onChange={(color) => setField({ color })} />
                <Slider label="Relief 浮雕" value={f.relief} min={0} max={1} step={0.01} format={pct} onChange={(relief) => setField({ relief })} />
              </>
            )}
          </div>
        ) : (
          <p className="hint">{MATERIAL_LABEL[mat]} draws its own surface: Pattern Layers come to it in a later step.</p>
        )}
      </More>
    </div>
  );
}


/** Pattern Layers 图案图层 (scene/patternLayers.ts): up to 4 textures over the Pattern and the Field, listed top first. */
function PatternLayers({ layers, first, set, latest, paintOk }: { layers: PatternLayer[]; first: number; set: (l: PatternLayer[]) => void; latest: () => PatternLayer[]; paintOk: boolean }) {
  const hasPaint = layers.some((l) => l.type === "paint");
  const put = (i: number, p: Partial<PatternLayer>) => set(latest().map((l, k) => (k === i ? { ...l, ...p } : l)));
  const move = (i: number, d: number) => { const xs = [...latest()], j = i + d; if (j < 0 || j >= xs.length) return; [xs[i], xs[j]] = [xs[j], xs[i]]; set(xs); };
  return (
    <div className="layer-line">
      <span className="ctl-label group-title">Pattern layers 图案图层 <span className="dim">{layers.length}/{MAX_LAYERS} · top = on top 上面的盖住下面的</span></span>
      {!layers.length && <p className="hint">Lay up to 4 patterns over this material, each with its own color, blend and opacity. 在材质上叠最多 4 层图案。</p>}
      {layers.length < MAX_LAYERS && <button type="button" className="ghost" onClick={() => set([...latest(), { ...LAYER_DEFAULT }])}>+ Add pattern layer 加一层图案</button>}
      {layers.length < MAX_LAYERS && paintOk && !hasPaint && <button type="button" className="ghost" onClick={() => set([...latest(), brushLayer({ seed: strokeSeed() })])}>+ Add brush layer 加一层笔触</button>}
      {hasPaint && !paintOk && <p className="hint">The paint layer shows on Natural and the drawn looks only. 颜料层只在写实和画风上显示。</p>}
      {[...layers.keys()].reverse().map((i) => {
        const l = layers[i], tsl = !!TSL[l.type];
        if (l.type === "paint") return (
          <details key={i} className="subgroup pattern-layer" open={i === layers.length - 1}>
            <summary>
              <button type="button" className="layer-eye" aria-pressed={l.on} title={l.on ? "Hide 隐藏" : "Show 显示"} onClick={(e) => { e.preventDefault(); put(i, { on: !l.on }); }}>{l.on ? "👁" : "–"}</button>{" "}
              {first + i} · brush 笔触 · {pct(l.opacity)}
            </summary>
            <div className="presets">
              <button type="button" className="ghost" onClick={() => set(latest().filter((_, k) => k !== i))}>✕ Remove 删除</button>
            </div>
            <p className="hint">Brush strokes over the part, wet then drying; Paint color 0 = the strokes only, on the part's own color. Always over the pattern layers. 笔触刷在表面；颜料颜色 0 = 只留笔触。总在图案层上面。</p>
            <Slider label="Opacity 不透明度" value={l.opacity} min={0} max={1} step={0.01} format={pct} onChange={(opacity) => put(i, { opacity })} />
            <PaintFilmControls p={l.paint} set={(patch) => put(i, { paint: { ...PAINT_FILM_DEFAULT, ...latest()[i]?.paint, ...patch } })} />
          </details>
        );
        return (
          <details key={i} className="subgroup pattern-layer" open={i === layers.length - 1}>
            <summary>
              <button type="button" className="layer-eye" aria-pressed={l.on} title={l.on ? "Hide 隐藏" : "Show 显示"} onClick={(e) => { e.preventDefault(); put(i, { on: !l.on }); }}>{l.on ? "👁" : "–"}</button>{" "}
              {first + i} · {l.type} · {pct(l.opacity)}
            </summary>
            <div className="presets">
              <button type="button" className="ghost" disabled={i === layers.length - 1} onClick={() => move(i, 1)}>↑ Up 上移</button>
              <button type="button" className="ghost" disabled={i === 0} onClick={() => move(i, -1)}>↓ Down 下移</button>
              <button type="button" className="ghost" onClick={() => set(latest().filter((_, k) => k !== i))}>✕ Remove 删除</button>
            </div>
            <PatternPicker label="Texture 纹理" value={l.type} onChange={(type) => type !== "none" && put(i, { type })} />
            {/* Blend 混合 hidden (owner, 2026-12-16): a layer keeps the blend it has (Random: Normal only) */}
            <Slider label="Opacity 不透明度" value={l.opacity} min={0} max={1} step={0.01} format={pct} onChange={(opacity) => put(i, { opacity })} />
            {!tsl && <ColorPicker label="Color 颜色" value={l.color} onChange={(color) => put(i, { color })} />}
            {!tsl && <Slider label="Scale 密度" value={l.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => put(i, { scale })} />}
            {tsl && <TslControls type={l.type} params={l.params} colors={l.colors} setParams={(params) => put(i, { params })} setColors={(colors) => put(i, { colors })} />}
            <Slider label="Sharp 锐利" value={l.sharp} min={0} max={1} step={0.01} format={pct} onChange={(sharp) => put(i, { sharp })} />
            <Slider label="Bleed 渗边" value={l.bleed} min={0} max={1} step={0.01} format={pct} onChange={(bleed) => put(i, { bleed })} />
            <Slider label="Flow 流动" value={l.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => put(i, { flow })} />
            {!isSurfacePattern(l.type as Parameters<typeof isSurfacePattern>[0]) && (
              <Choice label="Map 贴法" value={l.map} onChange={(map) => put(i, { map })} options={[{ value: "solid", label: "Solid 实体" }, { value: "surface", label: "Surface 沿表面" }]} />
            )}
          </details>
        );
      })}
      {layers.length > 0 && <p className="hint">Each layer is drawn in the part's own shader: no extra mesh or pass.</p>}
    </div>
  );
}
