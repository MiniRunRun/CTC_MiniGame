// Material editors (材质编辑), shared by the Garden panel (one per part) and the Lab (A and B layers):
// Color 颜色 (ramp + what drives it) and Material Style 风格 with every style's own settings.
// They only take a value and a setter, so they don't care which store the value lives in.
import { AuraEditor } from "./AuraEditor";
import { randomRamp } from "../plant/randomRamp";
import { useMemo } from "react";
import SpectrumBall from "./SpectrumBall";
import LeafPhotoControls from "./LeafPhotoControls";
import { PatternPicker, TslControls } from "./PatternPicker";
import { STYLE_NAME } from "./styleNames";
import { TSL } from "../scene/tslTextures";
import { isSurfacePattern } from "../scene/patterns";
import { Choice, ColorPicker, More, RampEditor, Slider, changed, deg, pct } from "./controls";
import { paintMatcap } from "../scene/matcap";
import { leafLookOn } from "../scene/leafLook";
import { isLook, type LookType } from "../scene/look";
import { GlitchFxEditor } from "./GlitchFxEditor";
import { AURA_DEFAULT, AIRBRUSH_DEFAULT, AIRBRUSH_LINE_COLORS, FROST_DEFAULT, GLASS_IOR_DEFAULT, HEAT_DEFAULT, TEX_INPUT_DEFAULT, HYDRA_MATERIAL_DEFAULT, PAINT_FILM_DEFAULT, WEAR_DEFAULT, LEAF_OFF, PETAL_LOOK_DEFAULT, RAMP_PRESETS, strokeSeed } from "../plant/spec";
import type { MonoSpec } from "../plant/spec";
import type { FrostSpec, HeatSpec, MaskBy, PaintFilmSpec, TexInputSpec } from "../plant/spec";
import type { AnimationSpec, BuildSpec, ColorBy, ColorSpec, DreamSpec, GlitchSpec, LeafLookSpec, LookSpec, MaterialSpec, MaterialType, PatternSpec, PearlSpec } from "../plant/spec";

export const COLOR_BY = [
  { value: "part" as const, label: "Solid 部件色" },
  { value: "along" as const, label: "Base to tip 沿长度" },
  { value: "up" as const, label: "Bottom to top 上下" },
  { value: "facing" as const, label: "Center to rim 朝向" },
  { value: "noise" as const, label: "Blotchy 噪声" },
  { value: "piece" as const, label: "Per piece 每块" },
  { value: "image" as const, label: "Image 图片" },
  { value: "direction" as const, label: "Rainbow sweep 光谱 ⟲" },
  { value: "texture" as const, label: "Patterned 纹理" },
];

/** What the ends of the ramp mean for each driver, to label the first and last color. */
const RAMP_ENDS: Record<ColorBy, [string, string]> = {
  part: ["center 中心", "edge 边缘"], // used by Dream's fallback
  along: ["base 根部", "tip 尖端"],
  up: ["under 底面", "top 顶面"],
  facing: ["center 中心", "edge 边缘"],
  noise: ["low 低", "high 高"],
  piece: ["", ""],
  image: ["", ""],
  direction: ["start 起点", "end 终点 (handle)"],
  texture: ["low 低", "high 高"],
};

/** Reads a picture file and shrinks it to at most 128 px (kept small: it is saved inside the flower's settings). */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 128 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * s));
      c.height = Math.max(1, Math.round(img.height * s));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image")); };
    img.src = url;
  });
}

/** Color → Spectrum 光谱: drag the gradient's direction on a ball (SpectrumBall), across the shape or by facing. */
function SpectrumControls({ c, set }: { c: ColorSpec; set: (patch: Partial<ColorSpec>) => void }) {
  const dir = c.dir ?? [0.6, 0.8, 0];
  const axis = (d: [number, number, number]) => () => set({ dir: d });
  return (
    <>
      <div className="spectrum">
        <SpectrumBall dir={dir} ramp={c.ramp} repeat={c.repeat} onChange={(d) => set({ dir: d })} />
        <div className="spectrum-side">
          <button type="button" className="ghost" onClick={() => set({ dir: [-dir[0], -dir[1], -dir[2]] })}>Flip 反向</button>
          <button type="button" className="ghost" onClick={() => set({ dir: [dir[0], dir[1], -dir[2]] })}>{dir[2] < 0 ? "Front 前面" : "Back 背面"}</button>
          <button type="button" className="ghost" onClick={axis([1, 0, 0])}>→ X</button>
          <button type="button" className="ghost" onClick={axis([0, 1, 0])}>↑ Y</button>
          <button type="button" className="ghost" onClick={axis([0, 0, 1])}>⊙ Z</button>
        </div>
      </div>
      <p className="hint">Drag the white handle: the ramp runs from the dark dot to it. Blades: right = toward the tip, up = front face.</p>
      <Choice
        label="Follow 依据"
        value={c.dirBy ?? "shape"}
        onChange={(dirBy) => set({ dirBy })}
        options={[
          { value: "shape", label: "Across shape 按形状" },
          { value: "facing", label: "Facing 按朝向" },
        ]}
      />
    </>
  );
}

/** Color → Image: upload, pixel count, wrap or project. */
function ImageControls({ c, set }: { c: ColorSpec; set: (patch: Partial<ColorSpec>) => void }) {
  return (
    <>
      <div className="presets">
        <span className="ctl-label">Image 图片</span>
        <label className="ghost file-button">
          {c.image ? "Replace 更换" : "Upload 上传"}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) set({ image: await shrinkImage(f) });
            e.target.value = "";
          }} />
        </label>
        {c.image && (
          <button type="button" className="ghost" onClick={() => set({ image: "" })}>Clear 清除</button>
        )}
        {c.image && <img className="image-thumb" src={c.image} alt="" />}
      </div>
      {!c.image && <p className="hint">No picture yet: showing rings of the ramp below. Works with Natural and Pearl (Part Colors on).</p>}
      <Slider label="Pixels 像素" value={c.pixels} min={4} max={128} step={1} format={(v) => `${v} px`} onChange={(pixels) => set({ pixels })} />
      <Choice
        label="Mapping 贴法"
        value={c.mapping}
        onChange={(mapping) => set({ mapping })}
        options={[
          { value: "wrap", label: "Wrap 包裹" },
          { value: "project", label: "Project 三向投影" },
        ]}
      />
    </>
  );
}

/**
 * Color 颜色 (top of the Material category): ONE ramp per part + what picks the spot on it (scene/partColor.ts).
 * Every material style reads it (Glitch keeps its own greys). "Part" = the Form colors as built, no ramp.
 */
export function ColorEditor({ c, set, style, build, lab = false }: {
  c: ColorSpec;
  set: (patch: Partial<ColorSpec>) => void;
  style: MaterialType; // the material that reads this color (Dream always shows the ramp)
  build: BuildSpec["mode"]; // the part's Build (Piece colors need pieces)
  /** Lab specimens have no Form: no Piece option (unless already set), and "Part" means the specimen's own colors. */
  lab?: boolean;
}) {
  const options = lab && c.by !== "piece" ? COLOR_BY.filter((o) => o.value !== "piece") : COLOR_BY;
  const showRamp = c.by !== "part" || style === "dream";
  const ends = RAMP_ENDS[c.by];
  const names = c.ramp.map((_, i) => (i === 0 && ends[0] ? `1 ${ends[0]}` : i === c.ramp.length - 1 && ends[1] ? `${i + 1} ${ends[1]}` : String(i + 1)));
  return (
    <div className="subgroup">
      <Choice label="Color By 颜色依据" value={c.by} onChange={(by) => set({ by })} options={options} />
      {c.by === "part" && style !== "dream" && (
        <p className="hint">{lab ? "Uses each specimen's own colors." : "Uses the Form colors."} Pick another option to color with a ramp.</p>
      )}
      {c.by === "piece" && build === "smooth" && <p className="hint">Piece colors need Form → Build = Pieces or Fused.</p>}
      {c.by === "image" && <ImageControls c={c} set={set} />}
      {c.by === "direction" && <SpectrumControls c={c} set={set} />}
      {c.by === "texture" && <ColorTextureControls c={c} set={set} />}
      {showRamp && (
        <>
          <RampEditor label="Ramp" colors={c.ramp} names={names} onChange={(ramp) => set({ ramp })} />
          <div className="presets">
            <span className="ctl-label">Ramp 色带</span>
            {Object.entries(RAMP_PRESETS).map(([name, ramp]) => (
              <button key={name} type="button" className="ghost" onClick={() => set({ ramp })}>
                {name}
              </button>
            ))}
            {lab && (
              <button type="button" className="ghost" title="A new random palette, same number of colors" onClick={() => set({ ramp: randomRamp(c.ramp.length) })}>
                Random 随机
              </button>
            )}
          </div>
          <More id="color" note={changed((c.repeat !== 1 ? 1 : 0) + (c.shift ? 1 : 0) + (c.levels ? 1 : 0) + (c.by === "piece" && c.spread > 0 ? 1 : 0))}>
            <div className="presets">
              <span className="ctl-label">Colors 颜色数 ({c.ramp.length})</span>
              <button type="button" className="ghost" disabled={c.ramp.length >= 5} onClick={() => set({ ramp: [...c.ramp, c.ramp[c.ramp.length - 1]] })}>
                + Color
              </button>
              <button type="button" className="ghost" disabled={c.ramp.length <= 2} onClick={() => set({ ramp: c.ramp.slice(0, -1) })}>
                − Color
              </button>
            </div>
            <Slider label="Repeat 重复" value={c.repeat} min={1} max={6} step={0.1} format={(v) => v.toFixed(1)} onChange={(repeat) => set({ repeat })} />
            <Slider label="Shift 偏移" value={c.shift ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(shift) => set({ shift })} />
            <Slider label="Levels 分层" value={c.levels ?? 0} min={0} max={8} step={1} format={(v) => (v < 2 ? "smooth 平滑" : String(v))} onChange={(levels) => set({ levels: levels < 2 ? 0 : levels })} />
            {c.by === "piece" && (
              <Slider label="Spread 每块渐变" value={c.spread} min={0} max={1} step={0.01} format={pct} onChange={(spread) => set({ spread })} />
            )}
          </More>
        </>
      )}
    </div>
  );
}

/**
 * Material category (材质) of every part section. Materials are still images; motion is in Animation.
 * Natural / Pearl 珍珠 / Dream 梦境 / Glitch 故障, each with its own settings, stored in spec.parts[part].material.
 */
export function MaterialEditor({ m, set, latest, halo, blade = true, petal = false, onOutline, recipe = false }: {
  m: MaterialSpec;
  set: (patch: Partial<MaterialSpec>) => void;
  /** The latest stored value: nested settings start from it so quick successive changes don't undo each other. */
  latest: () => MaterialSpec;
  halo: boolean; // Dream can grow a halo shell (not on the stem)
  blade?: boolean; // thin double-sided part (leaves, petals, sepals): shows the Leaf look 叶片质感
  petal?: boolean; // petals: shows Petal look 花瓣质感
  /** Leaf photo → the part's Form outline (Drawn); omitted where there is no Form (Lab). */
  onOutline?: (profile: number[]) => void;
  /** The Lab's Recipe panel (lab/RecipeEditor.tsx) picks the Material and the look: no Style picker / look controls here. */
  recipe?: boolean;
}) {
  const setType = (type: MaterialType) => set({ type });
  const setPearl = (patch: Partial<PearlSpec>) => set({ pearl: { ...latest().pearl, ...patch } });
  const setDream = (patch: Partial<DreamSpec>) => set({ dream: { ...latest().dream, ...patch } });
  const setGlitch = (patch: Partial<GlitchSpec>) => set({ glitch: { ...latest().glitch, ...patch } });
  const setPattern = (patch: Partial<PatternSpec>) => set({ pattern: { ...latest().pattern, ...patch } });
  return (
    <>
      {!recipe && <Choice
        label="Style 风格"
        value={m.type}
        onChange={setType}
        options={[
          { value: "natural", label: `${STYLE_NAME.natural} 自然` },
          { value: "pearl", label: `${STYLE_NAME.pearl} 珍珠` },
          { value: "dream", label: `${STYLE_NAME.dream} 梦境` },
          { value: "glitch", label: `${STYLE_NAME.glitch} 故障` },
          { value: "hydra", label: `${STYLE_NAME.hydra} 故障纹理` },
          { value: "frost", label: `${STYLE_NAME.frost} 磨砂梦幻` },
          { value: "heat", label: `${STYLE_NAME.heat} 热感` },
          { value: "aura", label: `${STYLE_NAME.aura} 光晕` },
          { value: "halftone", label: `${STYLE_NAME.halftone} 网点` },
          { value: "dither", label: `${STYLE_NAME.dither} 抖动` },
          { value: "paint", label: `${STYLE_NAME.paint} 颜料` },
          { value: "ink", label: `${STYLE_NAME.ink} 水墨` },
          { value: "toon", label: `${STYLE_NAME.toon} 木刻卡通` },
          { value: "pixel", label: `${STYLE_NAME.pixel} 像素` },
          { value: "ps1", label: `${STYLE_NAME.ps1}` },
          { value: "airbrush", label: `${STYLE_NAME.airbrush} 喷枪` },
        ]}
      />}
      {!recipe && isLook(m.type) && <LookControls type={m.type} l={m.look} set={(patch) => set({ look: { ...latest().look, ...patch } })} paint={m.paint} setPaint={(patch) => set({ paint: { ...PAINT_FILM_DEFAULT, ...latest().paint, ...patch } })} />}
      {(m.type === "natural" || isLook(m.type)) && (
        <>
          {/* Surface 质感: light through / rainbow / velvet. Under a drawn look it is the Natural shading beneath it. */}
          <More
            id="surface"
            label={isLook(m.type) ? "Surface 质感 (Natural shading underneath 底层光影)" : "Surface 质感"}
            note={changed([m.translucency, m.iridescence, m.sheen, m.metal ?? 0, m.glass ?? 0].filter((v) => v > 0).length + ((m.wear ?? WEAR_DEFAULT) !== WEAR_DEFAULT ? 1 : 0) + (m.gloss !== undefined ? 1 : 0))}
          >
            {/* Metal & Glass 金属与玻璃 (Blender Glossy / Glass BSDF). Roughness: missing = the part's own. */}
            <Slider label="Roughness 粗糙度" value={m.gloss ?? 0.5} min={0} max={1} step={0.01} format={(v) => (m.gloss === undefined ? "part 默认" : pct(v))} onChange={(gloss) => set({ gloss })} />
            <Slider label="Metal 金属" value={m.metal ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(metal) => set({ metal })} />
            <Slider label="Glass 玻璃" value={m.glass ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(glass) => set({ glass })} />
            {(m.glass ?? 0) > 0 && (
              <>
                <Slider label="IOR 折射率" value={m.ior ?? GLASS_IOR_DEFAULT} min={1} max={2.33} step={0.01} format={(v) => v.toFixed(2)} onChange={(ior) => set({ ior })} />
                <Slider label="Dispersion 色散" value={m.dispersion ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(dispersion) => set({ dispersion })} />
                <p className="hint">Glass bends what is behind it: it shows best over a ground or a busy background. Costs an extra render.</p>
              </>
            )}
            {(m.metal ?? 0) > 0 && <p className="hint">Metal reflects the room light: low Roughness = mirror, try Pattern Hammered 锤纹 with Bump.</p>}
            {m.type === "natural" && m.pattern.type === "none" && (m.metal ?? 0) === 0 && (m.glass ?? 0) === 0 && (
              <Slider label="Wear 自然痕迹" value={m.wear ?? WEAR_DEFAULT} min={0} max={1} step={0.01} format={pct} onChange={(wear) => set({ wear })} />
            )}
            <Slider label="Translucency 透光" value={m.translucency} min={0} max={1} step={0.01} format={pct} onChange={(translucency) => set({ translucency })} />
            <Slider label="Iridescence 虹彩" value={m.iridescence} min={0} max={1} step={0.01} format={pct} onChange={(iridescence) => set({ iridescence })} />
            <Slider label="Sheen 绒面" value={m.sheen} min={0} max={1} step={0.01} format={pct} onChange={(sheen) => set({ sheen })} />
            {m.sheen > 0 && <ColorPicker label="Sheen Color 绒面颜色" value={m.sheenColor} onChange={(sheenColor) => set({ sheenColor })} />}
            {petal && (
              <Slider label="Petal Look 花瓣质感" value={m.petal ?? PETAL_LOOK_DEFAULT} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ petal: v })} />
            )}
            {m.translucency > 0 && <p className="hint">Translucency shows when light comes from behind: turn the view toward the light.</p>}
          </More>
          {blade && (
            <More id="leaf" label="Leaf 叶片质感 · Photo 照片" note={leafLookOn(m.leaf) ? (m.leaf?.photo?.src ? "photo on 照片已开" : "on 已开") : undefined}>
              <LeafLookControls l={m.leaf ?? LEAF_OFF} set={(patch) => set({ leaf: { ...(latest().leaf ?? LEAF_OFF), ...patch } })} />
              <LeafPhotoControls l={m.leaf ?? LEAF_OFF} set={(patch) => set({ leaf: { ...(latest().leaf ?? LEAF_OFF), ...patch } })} onOutline={onOutline} />
            </More>
          )}
          <PatternControls p={m.pattern} set={setPattern} />
        </>
      )}
      {m.type === "pearl" && <PearlControls p={m.pearl} set={setPearl} />}
      {m.type === "dream" && <DreamControls d={m.dream} set={setDream} halo={halo} />}
      {m.type === "glitch" && <GlitchControls g={m.glitch} set={setGlitch} />}
      {m.type === "heat" && <HeatControls h={{ ...HEAT_DEFAULT, ...m.heat }} set={(patch) => set({ heat: { ...HEAT_DEFAULT, ...latest().heat, ...patch } })} />}
      {m.type === "aura" && <AuraEditor surface a={{ ...AURA_DEFAULT, ...m.aura }} set={(patch) => set({ aura: { ...AURA_DEFAULT, ...latest().aura, ...patch } })} />}
      {m.type === "frost" && <FrostControls f={{ ...FROST_DEFAULT, ...m.frost }} set={(patch) => set({ frost: { ...FROST_DEFAULT, ...latest().frost, ...patch } })} />}
      {m.type === "hydra" && (
        <GlitchFxEditor surface g={m.hydra ?? HYDRA_MATERIAL_DEFAULT} set={(patch) => set({ hydra: { ...(latest().hydra ?? HYDRA_MATERIAL_DEFAULT), ...patch } })} />
      )}
      <More id="texin" label="Input 输入 · texture 纹理" note={m.input && m.input.tex !== "none" ? "on 已开" : undefined}>
        <TexInputControls i={{ ...TEX_INPUT_DEFAULT, ...m.input }} type={m.type} set={(patch) => set({ input: { ...TEX_INPUT_DEFAULT, ...latest().input, ...patch } })} />
      </More>
    </>
  );
}

const TEX_EXTRA: { value: MaskBy | "none"; label: string }[] = [
  { value: "none", label: "None 无" },
  { value: "along", label: "Along 沿长度" },
  { value: "up", label: "Up 上下" },
];

/** Color by texture (2026-12-10): the shared texture engine picks the spot on the ramp (scene/texture.ts). */
const COLOR_TEX_DEFAULT: NonNullable<ColorSpec["texture"]> = { tex: "noise", scale: 6, flow: 0 };
function ColorTextureControls({ c, set }: { c: ColorSpec; set: (patch: Partial<ColorSpec>) => void }) {
  const t = c.texture ?? COLOR_TEX_DEFAULT;
  const put = (patch: Partial<typeof t>) => set({ texture: { ...t, ...patch } });
  const pattern = t.tex !== "along" && t.tex !== "up";
  return (
    <>
      <PatternPicker label="Texture 纹理" value={t.tex} onChange={(tex) => tex !== "none" && put({ tex })} extra={TEX_EXTRA.filter((x) => x.value !== "none")} />
      {pattern && !TSL[t.tex] && <Slider label="Scale 密度" value={t.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => put({ scale })} />}
      {TSL[t.tex] && <TslControls type={t.tex} params={t.params} setParams={(params) => put({ params })} noColors />}
      {pattern && <Slider label="Flow 流动" value={t.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => put({ flow })} />}
      {pattern && <Slider label="Sharp 锐利" value={t.sharp ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(sharp) => put({ sharp })} />}
    </>
  );
}

/** Input 输入 (scene/texInput.ts): a mask texture, picked and tuned like Mix → Mask, that the style draws with. */
function TexInputControls({ i, type, set }: { i: TexInputSpec; type: MaterialType; set: (patch: Partial<TexInputSpec>) => void }) {
  const pattern = i.tex !== "none" && i.tex !== "along" && i.tex !== "up";
  const solid = pattern && !isSurfacePattern(i.tex as Parameters<typeof isSurfacePattern>[0]);
  const tone = type === "heat" ? "Tone 明暗 → heat 热度" : isLook(type) && type !== "ps1" ? "Tone 明暗 → shading 明暗层次" : "Tone 明暗";
  return (
    <>
      <p className="hint">Pick a texture like the Mask, then what the style does with it. The mask itself is unchanged.</p>
      <PatternPicker label="Texture 纹理" value={i.tex} onChange={(tex) => set({ tex })} extra={TEX_EXTRA} />
      {i.tex !== "none" && (
        <>
          {pattern && !TSL[i.tex] && <Slider label="Scale 密度" value={i.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => set({ scale })} />}
          {TSL[i.tex] && <TslControls type={i.tex} params={i.params} setParams={(params) => set({ params })} noColors />}
          <Choice
            label="Use as 用作"
            value={i.use}
            onChange={(use) => set({ use })}
            options={[
              { value: "color", label: "Color 颜色" },
              { value: "tone", label: tone },
              { value: "lines", label: "Lines 等高线" },
              { value: "glow", label: "Glow 发光" },
            ]}
          />
          <Slider label="Amount 强度" value={i.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set({ amount })} />
          {i.use === "lines" && (
            <>
              <Slider label="Lines 线数" value={i.lines} min={2} max={30} step={1} format={(v) => String(v)} onChange={(lines) => set({ lines })} />
              <ColorPicker label="Line Color 线色" value={i.color} onChange={(color) => set({ color })} />
            </>
          )}
          {(i.use === "color" || i.use === "glow") && <p className="hint">Colors come from this layer's Color ramp.</p>}
          <Choice label="Invert 反转" value={i.invert ? "on" : "off"} onChange={(v) => set({ invert: v === "on" })} options={[{ value: "off", label: "Normal 正常" }, { value: "on", label: "Invert 反转" }]} />
          {solid && (
            <Choice label="Map 贴法" value={i.map ?? "solid"} onChange={(map) => set({ map })} options={[{ value: "solid", label: "Solid 3D 实体" }, { value: "surface", label: "Surface 沿表面" }]} />
          )}
          {pattern && <Slider label="Flow 流动" value={i.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />}
          {pattern && <Slider label="Sharp 锐利" value={i.sharp ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(sharp) => set({ sharp })} />}
          {pattern && <Slider label="Bleed 扎染渗边" value={i.bleed ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(bleed) => set({ bleed })} />}
        </>
      )}
    </>
  );
}

/** Heat 热感 (scene/heatMaterial.ts): the Heatfield look on the part. Colors come from the palette, not Color. */
function HeatControls({ h, set }: { h: HeatSpec; set: (patch: Partial<HeatSpec>) => void }) {
  return (
    <>
      <Choice
        label="Palette 色板"
        value={h.palette}
        onChange={(palette) => set({ palette })}
        options={[
          { value: "solarize", label: "Solarize 曝光" },
          { value: "thermal", label: "Thermal 热像" },
          { value: "solar", label: "Solar 日光" },
          { value: "acid", label: "Acid 酸性" },
        ]}
      />
      <Slider label="Bands 色带" value={h.bands} min={0.5} max={6} step={0.05} format={(v) => v.toFixed(2)} onChange={(bands) => set({ bands })} />
      <Slider label="Shift 偏移" value={h.shift} min={0} max={1} step={0.005} format={pct} onChange={(shift) => set({ shift })} />
      <Slider label="Rings 细环" value={h.rings} min={0} max={1} step={0.01} format={pct} onChange={(rings) => set({ rings })} />
      <Slider label="Light 光照" value={h.light} min={0} max={1} step={0.01} format={pct} onChange={(light) => set({ light })} />
      <Slider label="Warp 液化" value={h.warp} min={0} max={1} step={0.01} format={pct} onChange={(warp) => set({ warp })} />
      <Slider label="Scale 尺度" value={h.scale} min={0.5} max={8} step={0.05} format={(v) => v.toFixed(2)} onChange={(scale) => set({ scale })} />
      <Slider label="Ripple 波纹" value={h.ripple} min={0} max={1} step={0.01} format={pct} onChange={(ripple) => set({ ripple })} />
      <Slider label="Core 过曝" value={h.core} min={0.3} max={1.2} step={0.005} format={(v) => (v >= 1.2 ? "off 关" : v.toFixed(2))} onChange={(core) => set({ core })} />
      {h.core < 1.2 && <ColorPicker label="Core Color 过曝色" value={h.coreColor} onChange={(coreColor) => set({ coreColor })} />}
      <Slider label="Grain 颗粒" value={h.grain} min={0} max={0.25} step={0.005} format={(v) => v.toFixed(3)} onChange={(grain) => set({ grain })} />
      <Slider label="Cycle 色环流动" value={h.cycle} min={0} max={1} step={0.01} format={pct} onChange={(cycle) => set({ cycle })} />
      <p className="hint">After the Heatfield tool: heat = how much the part faces you (Light mixes in the sun), bent by liquid noise. Animation → Pattern makes it flow and cycle. Looks best on black.</p>
    </>
  );
}

/** Frosted Dream 磨砂梦幻 (scene/frostMaterial.ts): grain, edge, second layer. Colors come from Color (use Along). */
function FrostControls({ f, set }: { f: FrostSpec; set: (patch: Partial<FrostSpec>) => void }) {
  return (
    <>
      <p className="hint">The gradient is this part's Color: try Color By → Along 沿长度 with 3–4 colors, on a light background.</p>
      <Slider label="Grain 颗粒" value={f.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
      <Slider label="Grain Size 颗粒大小" value={f.grainSize} min={1} max={4} step={0.5} format={(v) => `${v} px`} onChange={(grainSize) => set({ grainSize })} />
      <Slider label="Edge Glow 边缘化开" value={f.edge} min={0} max={1} step={0.01} format={pct} onChange={(edge) => set({ edge })} />
      {f.edge > 0 && <ColorPicker label="Edge Color 边缘颜色" value={f.edgeColor} onChange={(edgeColor) => set({ edgeColor })} />}
      <Slider label="See-through Edge 边缘透明" value={f.soft} min={0} max={1} step={0.01} format={pct} onChange={(soft) => set({ soft })} />
      <Slider label="Flow 流动" value={f.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
      <Choice
        label="Second Layer 第二层"
        value={f.pattern}
        onChange={(pattern) => set({ pattern })}
        options={[
          { value: "none", label: "None 无" },
          { value: "flecks", label: "Flecks 碎点" },
          { value: "stripes", label: "Stripes 斜条纹" },
        ]}
      />
      {f.pattern !== "none" && (
        <>
          <ColorPicker label="Layer Color 图案颜色" value={f.patColor} onChange={(patColor) => set({ patColor })} />
          <Slider label="Amount 强度" value={f.patAmount} min={0} max={1} step={0.01} format={pct} onChange={(patAmount) => set({ patAmount })} />
          <Slider label={f.pattern === "flecks" ? "Size 大小" : "Count 条数"} value={f.patScale} min={1} max={30} step={0.5} format={(v) => v.toFixed(1)} onChange={(patScale) => set({ patScale })} />
          <Slider label={f.pattern === "flecks" ? "Density 密度" : "Width 宽度"} value={f.patWidth} min={0} max={1} step={0.01} format={pct} onChange={(patWidth) => set({ patWidth })} />
          {f.pattern === "stripes" && <Slider label="Lean 倾斜" value={f.patTwist} min={-1} max={1} step={0.01} format={(v) => v.toFixed(2)} onChange={(patTwist) => set({ patTwist })} />}
          <Slider label="From 起点" value={f.patFrom} min={0} max={1} step={0.01} format={pct} onChange={(patFrom) => set({ patFrom })} />
          <Slider label="To 终点" value={f.patTo} min={0} max={1} step={0.01} format={pct} onChange={(patTo) => set({ patTo })} />
          <Slider label="Fade 渐隐" value={f.patFade} min={0} max={0.5} step={0.01} format={pct} onChange={(patFade) => set({ patFade })} />
        </>
      )}
    </>
  );
}

const LOOK_HINT: Record<LookType, string> = {
  halftone: "Printed look: CMYK dots on paper.",
  dither: "Ordered dots in a few tones between Ink (dark) and Paper (light).",
  paint: "Wet paint brushed on: strokes lay paint, thick paint runs, then it dries and stays (like justpainting.wtf). Tone shades the part's own color; Palette lays the colors below. 湿颜料一笔笔刷上、流挂、变干。",
  ink: "Dark outline where the surface turns away, flat color washed onto paper.",
  toon: "Woodblock-print cel shading: 2–4 flat light bands with rough cut edges, cool shadows, an ink outline.",
  pixel: "Flat facets snapped to a coarse pixel grid, fewer colors.",
  ps1: "Wobbly vertices on a ~240-line grid, 15-bit color.",
  airbrush: "Airbrush poster: chrome that mirrors a painted sky and ground with a bright horizon (Metal), soft spray from Dark through the part color to Light, a glow at the edge; optional colored contour lines (Lines). Try a black background. 喷枪海报：金属镜面（天空/地平线/地面）、柔和喷涂明暗、边缘发光、可选多色描边，配黑色背景。",
};
const LOOK_SIZE: Partial<Record<LookType, string>> = {
  halftone: "Dot Size 网点大小",
  dither: "Cell 颗粒大小",
  pixel: "Pixel Size 像素大小",
};

/** Airbrush 喷枪 (look.ts mode 8): spray ends, contour lines (count, colors outermost first, width, gap), edge glow. */
function AirbrushControls({ l, set }: { l: LookSpec; set: (patch: Partial<LookSpec>) => void }) {
  const lines = l.lines ?? AIRBRUSH_DEFAULT.lines;
  const all = [...lines, ...AIRBRUSH_LINE_COLORS.slice(lines.length)].slice(0, 4); // colors kept for lines switched back on
  return (
    <>
      <ColorPicker label="Dark 暗部" value={l.ink} onChange={(ink) => set({ ink })} />
      <ColorPicker label="Light 亮部" value={l.paper} onChange={(paper) => set({ paper })} />
      <Slider label="Metal 金属" value={l.metal ?? AIRBRUSH_DEFAULT.metal} min={0} max={1} step={0.01} format={pct} onChange={(metal) => set({ metal })} />
      <Slider label="Glow 边缘发光" value={l.glow ?? AIRBRUSH_DEFAULT.glow} min={0} max={1} step={0.01} format={pct} onChange={(glow) => set({ glow })} />
      <Slider label="Lines 描边条数" value={lines.length} min={0} max={4} step={1} format={(v) => String(v)} onChange={(n) => set({ lines: all.slice(0, n) })} />
      {lines.map((c, i) => (
        <ColorPicker key={i} label={`Line ${i + 1} 第${i + 1}条${i === 0 ? " (outer 最外)" : ""}`} value={c} onChange={(v) => set({ lines: lines.map((x, j) => (j === i ? v : x)) })} />
      ))}
      {lines.length > 0 && (
        <>
          <Slider label="Line width 线宽" value={l.outline} min={0} max={1} step={0.01} format={pct} onChange={(outline) => set({ outline })} />
          <Slider label="Gap 间距" value={l.gap ?? AIRBRUSH_DEFAULT.gap} min={0} max={1} step={0.01} format={pct} onChange={(gap) => set({ gap })} />
        </>
      )}
    </>
  );
}

/** Paint 颜料 (scene/paintFilm.ts): the brushes, the paint, how it runs and dries, how it shows. */
export function PaintFilmControls({ p: own, set }: { p?: PaintFilmSpec; set: (patch: Partial<PaintFilmSpec>) => void }) {
  const p = { ...PAINT_FILM_DEFAULT, ...own };
  const n = (label: string, key: keyof PaintFilmSpec, min: number, max: number, step: number, format: (v: number) => string = (v) => v.toFixed(2)) => (
    <Slider label={label} value={p[key] as number} min={min} max={max} step={step} format={format} onChange={(v) => set({ [key]: v })} />
  );
  return (
    <>
      <span className="ctl-label group-title">Brushes 笔刷</span>
      <button type="button" className="ghost" onClick={() => set({ seed: strokeSeed(p.seed) })}>🎲 New strokes 换笔触</button>
      {n("Brushes 笔刷数", "brushes", 1, 32, 1, (v) => String(v))}
      {n("Speed 速度", "speed", 0.2, 4, 0.1, (v) => v.toFixed(1))}
      {n("Width 笔宽", "size", 0.03, 0.6, 0.01)}
      {n("Length 笔长", "length", 0.1, 3, 0.05)}
      {n("Thickness 厚度 (µm)", "thickness", 5, 120, 1, (v) => `${Math.round(v)}`)}
      {n("Curve 弯曲", "curve", 0, 1, 0.01, pct)}
      {n("Bristles 笔毛", "bristles", 0, 1, 0.01, pct)}
      {n("Painting time 作画时长 (s)", "time", 1, 60, 1, (v) => `${Math.round(v)} s`)}
      <span className="ctl-label group-title">Color 颜色</span>
      <Slider label="Paint color 颜料颜色" value={p.color ?? 1} min={0} max={1} step={0.01} format={(v) => (v === 0 ? "0 · strokes only 只留笔触" : pct(v))} onChange={(color) => set({ color })} />
      <Choice<PaintFilmSpec["colourMode"]> label="Colors 颜色来源" value={p.colourMode} onChange={(colourMode) => set({ colourMode })}
        options={[{ value: "palette", label: "Paint colors 颜料色" }, { value: "tone", label: "Tone 本色深浅" }]} />
      {p.colourMode === "palette" && !p.palette && <p className="hint">Paints in the part's own colors. 用部件自己的颜色。<button type="button" className="ghost" onClick={() => set({ palette: ["#e8d9b8", "#6f8f5a", "#c4553d", "#2f3a52"] })}>Own colors 自选颜色</button></p>}
      {p.colourMode === "palette" && p.palette?.map((c, i, all) => (
        <ColorPicker key={i} label={`Paint ${i + 1} 颜料${i + 1}`} value={c} onChange={(v) => set({ palette: all.map((x, j) => (j === i ? v : x)) })} />
      ))}
      {p.colourMode === "palette" && p.palette && <button type="button" className="ghost" onClick={() => set({ palette: undefined })}>Part colors 用部件颜色</button>}
      {n("Light / dark 明暗变化", "valueJitter", 0, 1, 0.01, pct)}
      {n("Warm / cool 冷暖变化", "hueJitter", 0, 0.5, 0.01, pct)}
      <span className="ctl-label group-title">Wet paint 湿颜料</span>
      {n("Drying 干燥速度 (µm/s)", "dry", 0.5, 30, 0.5, (v) => v.toFixed(1))}
      {n("Runs 流挂", "runs", 0, 4, 0.05)}
      <Choice<PaintFilmSpec["runDir"]> label="Runs toward 流向" value={p.runDir} onChange={(runDir) => set({ runDir })}
        options={[{ value: "tip", label: "Tip 尖端" }, { value: "base", label: "Base 根部" }]} />
      <span className="ctl-label group-title">Shows as 显示</span>
      {n("Paint shown 颜料显示", "amount", 0, 1, 0.01, pct)}
      {n("Relief 厚涂起伏", "relief", 0, 3, 0.05)}
      {n("Wet roughness 湿时粗糙", "wetGloss", 0, 1, 0.01, pct)}
      {n("Dry roughness 干后粗糙", "dryRough", 0, 1, 0.01, pct)}
    </>
  );
}

/** Drawn looks (scene/look.ts): halftone … ps1, and Paint 颜料 (paintFilm.ts). They sit on top of Natural, so its settings follow below. */
export function LookControls({ type, l, set, paint, setPaint }: { type: LookType; l: LookSpec; set: (patch: Partial<LookSpec>) => void; paint?: PaintFilmSpec; setPaint?: (patch: Partial<PaintFilmSpec>) => void }) {
  if (type === "paint") return <div className="subgroup"><p className="hint">{LOOK_HINT.paint}</p>{setPaint && <PaintFilmControls p={paint} set={setPaint} />}</div>;
  const size = LOOK_SIZE[type];
  return (
    <div className="subgroup">
      <p className="hint">{LOOK_HINT[type]}</p>
      {size && <Slider label={size} value={l.size} min={2} max={24} step={1} format={(v) => `${v} px`} onChange={(v) => set({ size: v })} />}
      {type !== "halftone" && type !== "ps1" && type !== "airbrush" && (
        <Slider label={type === "toon" ? "Bands 色块层数" : "Levels 色阶"} value={l.levels} min={2} max={type === "toon" ? 4 : 16} step={1} format={(v) => String(v)} onChange={(levels) => set({ levels })} />
      )}
      {(type === "ink" || type === "toon") && <Slider label="Outline 描边" value={l.outline} min={0} max={1} step={0.01} format={pct} onChange={(outline) => set({ outline })} />}
      {(type === "halftone" || type === "dither" || type === "ink" || type === "toon") && (
        <ColorPicker label={type === "toon" ? "Highlight 高光" : "Paper 纸色"} value={l.paper} onChange={(paper) => set({ paper })} />
      )}
      {(type === "halftone" || type === "dither" || type === "ink" || type === "toon") && <ColorPicker label="Ink 墨色" value={l.ink} onChange={(ink) => set({ ink })} />}
      {type === "airbrush" && <AirbrushControls l={l} set={set} />}
    </div>
  );
}

/** Natural → Pattern 图案: a 3D pattern through the part, or drawn along its surface (scene/surface.ts). */
export function PatternControls({ p, set }: { p: PatternSpec; set: (patch: Partial<PatternSpec>) => void }) {
  return (
    <div className="subgroup">
      <PatternPicker
        label="Pattern 图案"
        value={p.type}
        onChange={(type) => {
          // A TSL Texture is a full image: show it whole; height-only ones need Bump to be seen.
          const t = TSL[type];
          const wasTsl = !!TSL[p.type];
          // A Surface pattern starts crisp and fully shown, like printed fabric.
          const surf = isSurfacePattern(type) && !isSurfacePattern(p.type) ? { amount: 1, sharp: Math.max(p.sharp ?? 0, 0.8) } : {};
          set({ type, ...(t && !wasTsl ? { amount: 1 } : {}), ...(t?.height && p.bump === 0 ? { bump: 0.6 } : {}), ...surf });
        }}
        extra={[{ value: "none", label: "None 无" }]}
      />
      {p.type !== "none" && (
        <>
          {TSL[p.type] ? (
            <TslControls type={p.type} params={p.params} colors={p.colors} setParams={(params) => set({ params })} setColors={(colors) => set({ colors })} />
          ) : (
            <>
              <Slider label="Scale 密度" value={p.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => set({ scale })} />
              <ColorPicker label="Color 图案颜色" value={p.color} onChange={(color) => set({ color })} />
            </>
          )}
          <Slider label={TSL[p.type] ? "Amount 显示强度" : "Amount 颜色强度"} value={p.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set({ amount })} />
          <More
            id="pattern"
            note={changed([p.sharp ?? 0, p.bleed ?? 0, p.bump, p.holes, p.depth, p.fade, p.glow, p.flow].filter((v) => v > 0).length + (p.map === "surface" ? 1 : 0))}
          >
            {!isSurfacePattern(p.type) && (
              <Choice
                label="Map 贴法"
                value={p.map ?? "solid"}
                onChange={(map) => set({ map })}
                options={[
                  { value: "solid", label: "Solid 3D 实体" },
                  { value: "surface", label: "Surface 沿表面" },
                ]}
              />
            )}
            <Slider label="Sharp 锐利" value={p.sharp ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(sharp) => set({ sharp })} />
            <Slider label="Bleed 扎染渗边" value={p.bleed ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(bleed) => set({ bleed })} />
            <Slider label="Bump 凹凸" value={p.bump} min={0} max={1} step={0.01} format={pct} onChange={(bump) => set({ bump })} />
            <Slider label="Holes 镂空" value={p.holes} min={0} max={1} step={0.01} format={pct} onChange={(holes) => set({ holes })} />
            <Slider label="Depth 体积深度" value={p.depth} min={0} max={1} step={0.01} format={pct} onChange={(depth) => set({ depth })} />
            <Slider label="Fade 褪色" value={p.fade} min={0} max={1} step={0.01} format={pct} onChange={(fade) => set({ fade })} />
            <Slider label="Glow 发光" value={p.glow} min={0} max={1} step={0.01} format={pct} onChange={(glow) => set({ glow })} />
            <Slider label="Flow 流动" value={p.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
            <p className="hint">
              {isSurfacePattern(p.type) || p.map === "surface"
                ? "Drawn along the surface: follows each blade from base to tip and wraps round stems. Sharp = hard two-tone edges; Bleed = ragged ikat-dyed edges."
                : "The pattern runs through the part like a solid material. Depth lets it glow from inside; Fade makes it see-through; Flow lets it drift."}
            </p>
          </More>
        </>
      )}
    </div>
  );
}

function PearlControls({ p, set }: { p: PearlSpec; set: (patch: Partial<PearlSpec>) => void }) {
  // Small picture of the painted light ball, so the player sees what the colors do.
  const preview = useMemo(() => paintMatcap(p, 96).toDataURL(), [p]);
  return (
    <>
      <img className="matcap-preview" src={preview} alt="Pearl light preview" />
      <ColorPicker label="Highlight 高光" value={p.highlight} onChange={(highlight) => set({ highlight })} />
      <ColorPicker label="Glow 光晕/边缘" value={p.glow} onChange={(glow) => set({ glow })} />
      <ColorPicker label="Body 主体" value={p.body} onChange={(body) => set({ body })} />
      <ColorPicker label="Shadow 暗部" value={p.shadow} onChange={(shadow) => set({ shadow })} />
      <More id="pearl">
        <Slider label="Highlight Size 高光大小" value={p.highlightSize} min={0.05} max={0.7} step={0.01} format={pct} onChange={(highlightSize) => set({ highlightSize })} />
        <Slider label="Softness 柔和度" value={p.softness} min={0} max={1} step={0.01} format={pct} onChange={(softness) => set({ softness })} />
        <Slider label="Rim 边缘光" value={p.rim} min={0} max={1} step={0.01} format={pct} onChange={(rim) => set({ rim })} />
        <Slider label="Light Angle 光源方向" value={p.lightAngle} min={0} max={360} step={1} format={deg} onChange={(lightAngle) => set({ lightAngle })} />
      </More>
      <Choice
        label="Part Colors 部件颜色"
        value={p.tint ? "on" : "off"}
        onChange={(v) => set({ tint: v === "on" })}
        options={[
          { value: "off", label: "Off 纯珍珠色" },
          { value: "on", label: "On 叠加部件颜色" },
        ]}
      />
    </>
  );
}

/** Dream material (inside the part). The blurred whole-screen version is 08 Effect. */
function DreamControls({ d, set, halo }: {
  d: DreamSpec;
  set: (patch: Partial<DreamSpec>) => void;
  halo: boolean; // part can have a halo shell (not the stem)
}) {
  return (
    <>
      <p className="hint">Uses the Color ramp above. Color "Part" = center → edge (facing).</p>
      <Slider label="Fringe 色散" value={d.fringe} min={0} max={1} step={0.01} format={pct} onChange={(fringe) => set({ fringe })} />
      <Slider label="Flow 流动" value={d.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
      <Slider label="Edge Fade 边缘淡出" value={d.edge} min={0} max={1} step={0.01} format={pct} onChange={(edge) => set({ edge })} />
      {halo && (
        <Slider label="Halo 光晕大小" value={d.halo} min={0} max={0.6} step={0.01} format={pct} onChange={(h) => set({ halo: h })} />
      )}
      {halo && d.halo > 0 && (
        <>
          <ColorPicker label="Halo Color 光晕颜色" value={d.haloColor} onChange={(haloColor) => set({ haloColor })} />
          <Slider label="Halo Opacity 光晕强度" value={d.haloOpacity} min={0} max={1} step={0.01} format={pct} onChange={(haloOpacity) => set({ haloOpacity })} />
        </>
      )}
    </>
  );
}

/** Glitch material (still image): grey levels, stripes, neon accents, grain. Tearing is in Animation. */
function GlitchControls({ g, set }: { g: GlitchSpec; set: (patch: Partial<GlitchSpec>) => void }) {
  return (
    <>
      <div
        className="ramp-preview"
        style={{ background: `linear-gradient(90deg, ${g.dark} 0 30%, ${g.mid} 30% 60%, ${g.light} 60% 80%, ${g.accent} 80% 90%, ${g.accent2} 90%)` }}
      />
      <Slider label="Levels 灰阶层数" value={g.levels} min={2} max={6} step={1} format={(v) => String(v)} onChange={(levels) => set({ levels })} />
      <Slider label="Stripes 竖条纹" value={g.stripes} min={0} max={1} step={0.01} format={pct} onChange={(stripes) => set({ stripes })} />
      <Slider label="Accents 强调色量" value={g.accents} min={0} max={1} step={0.01} format={pct} onChange={(accents) => set({ accents })} />
      <More id="glitch" label="Colors & more 颜色与更多">
        <ColorPicker label="Dark 暗灰" value={g.dark} onChange={(dark) => set({ dark })} />
        <ColorPicker label="Mid 中灰" value={g.mid} onChange={(mid) => set({ mid })} />
        <ColorPicker label="Light 亮色" value={g.light} onChange={(light) => set({ light })} />
        <ColorPicker label="Accent 1 强调色" value={g.accent} onChange={(accent) => set({ accent })} />
        <ColorPicker label="Accent 2 强调色" value={g.accent2} onChange={(accent2) => set({ accent2 })} />
        <Slider label="Stripe Width 条纹宽度" value={g.stripeWidth} min={2} max={12} step={0.5} format={(v) => `${v}px`} onChange={(stripeWidth) => set({ stripeWidth })} />
        <Slider label="Block Height 色块高度" value={g.block} min={0} max={1} step={0.01} format={pct} onChange={(block) => set({ block })} />
        <Slider label="Grain 颗粒" value={g.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
      </More>
    </>
  );
}

/**
 * Leaf look 叶片质感 (scene/leafLook.ts, after Habel et al. 2007): a generated vein map, glossy front / pale matte
 * back, and light through the leaf that is blocked where it is thick (veins), so a backlit leaf shows dark veins.
 */
function LeafLookControls({ l, set }: { l: LeafLookSpec; set: (patch: Partial<LeafLookSpec>) => void }) {
  return (
    <div className="subgroup">
      <span className="ctl-label">Leaf 叶片质感 (real leaf)</span>
      <Slider label="Veins 叶脉" value={l.veins} min={0} max={1} step={0.01} format={pct} onChange={(veins) => set({ veins })} />
      {l.veins > 0 && <Slider label="Vein Pairs 侧脉对数" value={l.veinCount} min={3} max={14} step={1} onChange={(veinCount) => set({ veinCount })} />}
      <Slider label="Gloss 正面蜡质光泽" value={l.gloss} min={0} max={1} step={0.01} format={pct} onChange={(gloss) => set({ gloss })} />
      <Slider label="Pale Back 背面浅色哑光" value={l.back} min={0} max={1} step={0.01} format={pct} onChange={(back) => set({ back })} />
      <Slider label="Thickness 厚度 (blocks light)" value={l.thickness} min={0} max={1} step={0.01} format={pct} onChange={(thickness) => set({ thickness })} />
      <Slider label="Variation 每片色差" value={l.vary} min={0} max={1} step={0.01} format={pct} onChange={(vary) => set({ vary })} />
      <p className="hint">With Translucency on, look toward the light: thin leaf glows yellow-green, veins stay dark. A photo (below) replaces the generated veins.</p>
    </div>
  );
}

/** Mono 黑白照片 effect sliders (flower Effect section and the Lab). */
export function MonoSliders({ m, set }: { m: MonoSpec; set: (patch: Partial<MonoSpec>) => void }) {
  return (
    <>
      <Slider label="Contrast 对比度" value={m.contrast} min={0.5} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(contrast) => set({ contrast })} />
      <Slider label="Brightness 亮度" value={m.brightness} min={-0.5} max={0.5} step={0.01} format={(v) => v.toFixed(2)} onChange={(brightness) => set({ brightness })} />
      <Slider label="Halation 白光晕" value={m.halation} min={0} max={1} step={0.01} format={pct} onChange={(halation) => set({ halation })} />
      <Slider label="Soft 柔焦" value={m.soft} min={0} max={1} step={0.01} format={pct} onChange={(soft) => set({ soft })} />
      <Slider label="Grain 颗粒" value={m.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
    </>
  );
}

/**
 * Animation 动画 of one part (Garden) or of the Lab experiment: ONE motion. Pattern motion = each style's own
 * motion (Dream bands flow, Glitch re-roll, halftone dots breathe, ink boils, Pearl light turns, dew drips…; see
 * look.ts, partMaterial.ts, wear.ts). Every style has one, so callers pass hasPattern = true.
 */
export function AnimationEditor({ a, set, hasPattern, hint }: {
  a: AnimationSpec;
  set: (patch: Partial<AnimationSpec>) => void;
  hasPattern: boolean;
  hint?: string;
}) {
  const type = a.type === "pattern" && !hasPattern ? "none" : a.type;
  return (
    <>
      <Choice
        label="Motion 动态"
        value={type}
        onChange={(t) => set({ type: t })}
        options={[
          { value: "none", label: "None 静止" },
          { value: "sway", label: "Sway 摇摆" },
          { value: "pulse", label: "Pulse 呼吸" },
          { value: "glitch", label: "Glitch 故障" },
          ...(hasPattern ? [{ value: "pattern" as const, label: "Pattern 图案流动" }] : []),
        ]}
      />
      {hint && type !== "none" && <p className="hint">{hint}</p>}
      {type !== "none" && (
        <>
          <Slider label="Amount 强度" value={a.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set({ amount })} />
          {type === "glitch" && (
            <Slider label="Glitch Bands 撕裂条高度" value={a.glitchBlock} min={0} max={1} step={0.01} format={pct} onChange={(glitchBlock) => set({ glitchBlock })} />
          )}
          <Slider label="Speed 速度" value={a.speed} min={0} max={1} step={0.01} format={pct} onChange={(speed) => set({ speed })} />
        </>
      )}
    </>
  );
}
