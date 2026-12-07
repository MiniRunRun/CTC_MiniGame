// Slider panel: one collapsible section per flower part (see docs/GAME_DESIGN.md).
// Every section has working controls. Shape groups have a "Drawn 手绘" option that opens a drawing pad.
import { useMemo, type ReactNode } from "react";
import { usePlant } from "../state/store";
import { Choice, ColorPicker, RampEditor, Slider, cm, deg, mm, pct } from "./controls";
import DrawPad from "./DrawPad";
import { petalWidth } from "../plant/petal";
import { leafWidth } from "../plant/leaf";
import { budWidth, sepalWidth } from "../plant/sepal";
import { paintMatcap } from "../scene/matcap";
import { isLook, type LookType } from "../scene/look";
import { buildPreset } from "../plant/spec";
import { RAMP_PRESETS } from "../plant/spec";
import type { BuildPreset, ColorBy, ColorSpec, DreamSpec, GlitchSpec, LookSpec, MaterialType, PartLayer, PartName, PartsSpec, PatternSpec, PearlSpec } from "../plant/spec";

/** One layer of one part from the store + a setter that merges into the latest state. */
function useLayer<P extends PartName, L extends PartLayer>(part: P, layer: L) {
  const value = usePlant((st) => st.spec.parts[part][layer]);
  const setPart = usePlant((st) => st.setPart);
  return [value, (patch: Partial<PartsSpec[P][L]>) => setPart(part, layer, patch)] as const;
}

const DRAWN = { value: "drawn" as const, label: "Drawn 手绘 ✎" };

function Section(props: { num: string; en: string; zh: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="section" open={props.open}>
      <summary>
        <span className="num">{props.num}</span> {props.en} <span className="zh">{props.zh}</span>
      </summary>
      <div className="section-body">{props.children}</div>
    </details>
  );
}

/**
 * One category inside a part section. Every part has the same four:
 * Form 形态 (shape, size, count, color) · Material 材质 · Animation 动画 · Growing State 生长状态.
 */
function Category(props: { en: string; zh: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="category" open={props.open}>
      <summary>
        {props.en} <span className="zh">{props.zh}</span>
      </summary>
      <div className="category-body">{props.children}</div>
    </details>
  );
}

const PRIMITIVES = [
  { value: "cube" as const, label: "Cube 方块" },
  { value: "sphere" as const, label: "Sphere 球" },
  { value: "gem" as const, label: "Gem 多面体" },
  { value: "cone" as const, label: "Cone 圆锥" },
  { value: "torus" as const, label: "Torus 圆环" },
  { value: "capsule" as const, label: "Capsule 胶囊" },
];

/**
 * Form → Build 构成 (plant/build.ts): Smooth, Pieces 拼块 (primitives scattered along the part) or Fused 融合
 * (the pieces melted into one blob). Abstract / Blocks / Cubes are presets of the same pieces settings.
 */
function BuildControls({ part }: { part: PartName }) {
  const [b, set] = useLayer(part, "build");
  const setPart = usePlant((st) => st.setPart);
  const also = PART_SECTIONS.find((x) => x.part === part)?.also ?? "";
  const flower = part === "petals" && b.mode === "fused" && b.flower;
  // A preset sets the build and the coloring that goes with it (Material → Color).
  const applyPreset = (k: BuildPreset) => {
    const p = buildPreset(k, part);
    set(p.build);
    setPart(part, "color", p.color);
  };
  return (
    <div className="subgroup">
      <Choice
        label={`Build 构成${also}`}
        value={b.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "smooth", label: "Smooth 平滑" },
          { value: "pieces", label: "Pieces 拼块" },
          { value: "fused", label: "Fused 融合" },
        ]}
      />
      {b.mode !== "smooth" && (
        <>
          <div className="presets">
            <span className="ctl-label">Preset 预设</span>
            {(["abstract", "blocks", "cubes"] as const).map((k) => (
              <button key={k} type="button" className="ghost" onClick={() => applyPreset(k)}>
                {{ abstract: "Abstract 抽象", blocks: "Blocks 积木", cubes: "Cubes 立方体" }[k]}
              </button>
            ))}
          </div>
          {part === "petals" && b.mode === "fused" && (
            <Choice
              label="Fuse 融合范围"
              value={b.flower ? "flower" : "part"}
              onChange={(v) => set({ flower: v === "flower" })}
              options={[
                { value: "part", label: "Each Petal 每片" },
                { value: "flower", label: "Whole Flower 整朵花" },
              ]}
            />
          )}
          {b.mode === "pieces" && <Choice label="Primitive 几何体" value={b.primitive} onChange={(primitive) => set({ primitive })} options={PRIMITIVES} />}
          {flower ? (
            <>
              <p className="hint">Melts every petal, a stalk to each petal and a center ball into one smooth shape.</p>
              <Slider label="Stalk Length 花梗长度" value={b.stalk} min={0} max={0.3} step={0.005} format={cm} onChange={(stalk) => set({ stalk })} />
              <Slider label="Stalk Width 花梗粗细" value={b.stalkWidth} min={0.002} max={0.04} step={0.001} format={mm} onChange={(stalkWidth) => set({ stalkWidth })} />
            </>
          ) : (
            <>
              <Slider label="Count 数量" value={b.count} min={1} max={120} step={1} format={(n) => (n === 1 ? "1 · whole part 整体" : String(n))} onChange={(count) => set({ count })} />
              <Slider label="Size 大小" value={b.scale} min={0.3} max={1.6} step={0.01} format={pct} onChange={(scale) => set({ scale })} />
              <Slider label="Variation 大小变化" value={b.variation} min={0} max={1} step={0.01} format={pct} onChange={(variation) => set({ variation })} />
              <Slider label="Tilt 倾斜" value={b.tilt} min={0} max={1} step={0.01} format={pct} onChange={(tilt) => set({ tilt })} />
            </>
          )}
          <Slider label="Width 宽度" value={b.width} min={0.1} max={2} step={0.01} format={pct} onChange={(width) => set({ width })} />
          <Slider label="Thickness 厚度" value={b.thickness} min={0.05} max={2} step={0.01} format={pct} onChange={(thickness) => set({ thickness })} />
          {b.mode === "pieces" && b.count > 1 && (
            <Choice
              label="Align 排列"
              value={b.align}
              onChange={(align) => set({ align })}
              options={[
                { value: "follow", label: "Follow 顺着走势" },
                { value: "grid", label: "Grid 网格" },
              ]}
            />
          )}
          {b.mode === "fused" && (
            <>
              <Slider label="Blend 融合度" value={b.blend} min={0} max={1} step={0.01} format={pct} onChange={(blend) => set({ blend })} />
              <Slider label="Detail 精度" value={b.detail} min={32} max={96} step={8} onChange={(detail) => set({ detail })} />
            </>
          )}
        </>
      )}
    </div>
  );
}

/** A flower-part section with its four categories. */
function PartSection(props: PartSectionDef & { num: string }) {
  const Shape = props.Shape;
  return (
    <Section num={props.num} en={props.en} zh={props.zh} open={props.open}>
      <Category en="Form" zh="形态" open>
        <Shape />
        <BuildControls part={props.part} />
      </Category>
      <Category en="Material" zh="材质">
        <ColorControls part={props.part} />
        <MaterialControls part={props.part} />
      </Category>
      <Category en="Animation" zh="动画">
        <AnimationControls part={props.part} />
      </Category>
      <Category en="Growing State" zh="生长状态">
        <p className="hint">Coming later 之后再设计.</p>
      </Category>
    </Section>
  );
}

function StemControls() {
  const [s, set] = useLayer("stem", "shape");
  const mode = usePlant((st) => st.spec.architecture.mode);
  return (
    <>
      <Choice
        label="Shape 形状"
        value={s.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "straight", label: "Straight 直线" },
          { value: "curved", label: "Curved 弯曲" },
          { value: "spiral", label: "Spiral 螺旋" },
        ]}
      />
      {s.shape !== "straight" && (
        <Slider label="Bend 弯曲度" value={s.bend} min={0} max={1} step={0.01} format={pct} onChange={(bend) => set({ bend })} />
      )}
      <Slider label="Length 长度" value={s.length} min={0.3} max={2} step={0.01} format={cm} onChange={(length) => set({ length })} />
      <Slider label="Thickness 粗细" value={s.thickness} min={0.005} max={0.05} step={0.001} format={mm} onChange={(thickness) => set({ thickness })} />
      <Slider label="Lean 倾斜" value={s.lean} min={0} max={60} step={1} format={deg} onChange={(lean) => set({ lean })} />
      <Slider label="Direction 生长方向" value={s.leanDirection} min={0} max={360} step={1} format={deg} onChange={(leanDirection) => set({ leanDirection })} />
      <ColorPicker label="Color 颜色" value={s.color} onChange={(color) => set({ color })} />
      <Slider label="Branching 分枝数量" value={s.branches} min={1} max={6} step={1} onChange={(branches) => set({ branches })} />
      {mode !== "branched" && <p className="hint">Branching is used by the Branched Flower architecture (06).</p>}
    </>
  );
}

function LeafControls() {
  const [l, set] = useLayer("leaves", "shape");
  return (
    <>
      <Choice
        label="Shape 形状"
        value={l.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "heart", label: "Heart 心形" },
          { value: "oval", label: "Oval 椭圆" },
          { value: "slender", label: "Slender 细长" },
          { value: "serrated", label: "Serrated 锯齿" },
          DRAWN,
        ]}
      />
      {l.shape === "drawn" && (
        <DrawPad width={(v) => leafWidth("drawn", v, l.drawn)} color={l.color} onDraw={(drawn) => set({ drawn })} />
      )}
      <Slider label="Number 叶片数量" value={l.count} min={0} max={16} step={1} onChange={(count) => set({ count })} />
      <Slider label="Size 大小" value={l.size} min={0.04} max={0.3} step={0.005} format={cm} onChange={(size) => set({ size })} />
      <Choice
        label="Arrangement 排列"
        value={l.arrangement}
        onChange={(arrangement) => set({ arrangement })}
        options={[
          { value: "alternate", label: "Alternate 互生" },
          { value: "opposite", label: "Opposite 对生" },
          { value: "whorled", label: "Whorled 轮生" },
        ]}
      />
      <Slider label="Angle 生长角度" value={l.angle} min={15} max={90} step={1} format={deg} onChange={(angle) => set({ angle })} />
      <ColorPicker label="Color 颜色" value={l.color} onChange={(color) => set({ color })} />
    </>
  );
}

function SepalControls() {
  const [sp, set] = useLayer("sepals", "shape");
  const petalColor = usePlant((st) => st.spec.parts.petals.shape.color);
  return (
    <>
      <Slider label="Sepal Count 萼片数量" value={sp.count} min={0} max={10} step={1} onChange={(count) => set({ count })} />
      <Choice
        label="Sepal Shape 萼片形状"
        value={sp.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "pointed", label: "Pointed 尖形" },
          { value: "round", label: "Round 圆形" },
          { value: "narrow", label: "Narrow 细长" },
          DRAWN,
        ]}
      />
      {sp.shape === "drawn" && (
        <DrawPad width={(v) => sepalWidth("drawn", v, sp.drawnSepal)} color={sp.color} onDraw={(drawnSepal) => set({ drawnSepal })} />
      )}
      <Choice
        label="Bud Shape 花蕾形状"
        value={sp.budShape}
        onChange={(budShape) => set({ budShape })}
        options={[
          { value: "round", label: "Round 圆形" },
          { value: "oval", label: "Oval 椭圆" },
          { value: "pointed", label: "Pointed 尖形" },
          DRAWN,
        ]}
      />
      {sp.budShape === "drawn" && (
        <DrawPad width={(v) => budWidth("drawn", v, sp.drawnBud)} color={petalColor} onDraw={(drawnBud) => set({ drawnBud })} />
      )}
      <Slider label="Bud Count 花蕾数量" value={sp.budCount} min={0} max={8} step={1} onChange={(budCount) => set({ budCount })} />
      <ColorPicker label="Color 颜色" value={sp.color} onChange={(color) => set({ color })} />
    </>
  );
}

function ArchitectureControls() {
  const a = usePlant((st) => st.spec.architecture);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof a>) => update("architecture", patch);
  return (
    <>
      <Choice
        label="Structure 结构"
        value={a.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "single", label: "Single 单茎单花" },
          { value: "branched", label: "Branched 分枝多花" },
          { value: "spike", label: "Spike 穗状花序" },
          { value: "cluster", label: "Cluster 聚集式花序" },
        ]}
      />
      {(a.mode === "spike" || a.mode === "cluster") && (
        <Slider label="Flowers 花朵数量" value={a.flowers} min={3} max={30} step={1} onChange={(flowers) => set({ flowers })} />
      )}
      {a.mode === "branched" && <p className="hint">Set the number of branches in 01 Stem → Branching.</p>}
    </>
  );
}

function PetalControls() {
  const [p, set] = useLayer("petals", "shape");
  return (
    <>
      <Choice
        label="Shape 形状"
        value={p.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "round", label: "Round 圆形" },
          { value: "pointed", label: "Pointed 尖形" },
          { value: "wavy", label: "Wavy 波浪形" },
          DRAWN,
        ]}
      />
      {p.shape === "drawn" && (
        <DrawPad width={(v) => petalWidth("drawn", v, p.drawn)} color={p.color} onDraw={(drawn) => set({ drawn })} />
      )}
      <Slider label="Number 数量" value={p.count} min={3} max={24} step={1} onChange={(count) => set({ count })} />
      <Slider label="Layers 层数" value={p.layers} min={1} max={4} step={1} format={(n) => (n === 1 ? "1 · single 单层" : `${n} · multi 多层`)} onChange={(layers) => set({ layers })} />
      {p.layers > 1 && (
        <Choice
          label="Layering 层次"
          value={p.stack ? "stacked" : "natural"}
          onChange={(v) => set({ stack: v === "stacked" })}
          options={[
            { value: "natural", label: "Natural 自然" },
            { value: "stacked", label: "Stacked 叠放" },
          ]}
        />
      )}
      {p.layers > 1 && p.stack && (
        <Slider label="Layer Gap 层间距" value={p.layerGap} min={-0.15} max={0.15} step={0.005} format={cm} onChange={(layerGap) => set({ layerGap })} />
      )}
      <Slider label="Size 大小" value={p.size} min={0.05} max={0.4} step={0.005} format={cm} onChange={(size) => set({ size })} />
      <Slider label="Curvature 弯曲程度" value={p.curvature} min={-1} max={1} step={0.01} format={pct} onChange={(curvature) => set({ curvature })} />
      <Slider label="Spread 张开角度" value={p.spread} min={10} max={120} step={1} format={deg} onChange={(spread) => set({ spread })} />
      <ColorPicker label="Color 颜色" value={p.color} onChange={(color) => set({ color })} />
    </>
  );
}

function CenterControls() {
  const [c, set] = useLayer("center", "shape");
  return (
    <>
      <Choice
        label="Type 类型"
        value={c.type}
        onChange={(type) => set({ type })}
        options={[
          { value: "disc", label: "Disc 圆盘形" },
          { value: "column", label: "Column 柱状" },
          { value: "stamens", label: "Stamens 花蕊群" },
        ]}
      />
      <Slider label="Size 直径" value={c.size} min={0.02} max={0.25} step={0.005} format={cm} onChange={(size) => set({ size })} />
      <Slider label="Height 突出程度" value={c.height} min={0} max={0.15} step={0.002} format={cm} onChange={(height) => set({ height })} />
      <Slider label="Density 密度" value={c.density} min={0} max={400} step={1} onChange={(density) => set({ density })} />
      <ColorPicker label="Color 中心颜色" value={c.color} onChange={(color) => set({ color })} />
    </>
  );
}

const COLOR_BY = [
  { value: "part" as const, label: "Part 部件色" },
  { value: "along" as const, label: "Along 沿长度" },
  { value: "up" as const, label: "Up 上下" },
  { value: "facing" as const, label: "Facing 朝向" },
  { value: "noise" as const, label: "Noise 噪声" },
  { value: "piece" as const, label: "Piece 每块" },
  { value: "image" as const, label: "Image 图片" },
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
function ColorControls({ part }: { part: PartName }) {
  const [c, set] = useLayer(part, "color");
  const style = usePlant((st) => st.spec.parts[part].material.type);
  const build = usePlant((st) => st.spec.parts[part].build.mode);
  const showRamp = c.by !== "part" || style === "dream";
  const ends = RAMP_ENDS[c.by];
  const names = c.ramp.map((_, i) => (i === 0 && ends[0] ? `1 ${ends[0]}` : i === c.ramp.length - 1 && ends[1] ? `${i + 1} ${ends[1]}` : String(i + 1)));
  return (
    <div className="subgroup">
      <Choice label="Color By 颜色依据" value={c.by} onChange={(by) => set({ by })} options={COLOR_BY} />
      {c.by === "part" && style !== "dream" && <p className="hint">Uses the Form colors. Pick another option to color with a ramp.</p>}
      {c.by === "piece" && build === "smooth" && <p className="hint">Piece colors need Form → Build = Pieces or Fused.</p>}
      {c.by === "image" && <ImageControls c={c} set={set} />}
      {showRamp && (
        <>
          <RampEditor label="Ramp" colors={c.ramp} names={names} onChange={(ramp) => set({ ramp })} />
          <div className="presets">
            <span className="ctl-label">Ramp 色带</span>
            <button type="button" className="ghost" disabled={c.ramp.length >= 5} onClick={() => set({ ramp: [...c.ramp, c.ramp[c.ramp.length - 1]] })}>
              + Color
            </button>
            <button type="button" className="ghost" disabled={c.ramp.length <= 2} onClick={() => set({ ramp: c.ramp.slice(0, -1) })}>
              − Color
            </button>
            {Object.entries(RAMP_PRESETS).map(([name, ramp]) => (
              <button key={name} type="button" className="ghost" onClick={() => set({ ramp })}>
                {name}
              </button>
            ))}
          </div>
          <Slider label="Repeat 重复" value={c.repeat} min={1} max={6} step={0.1} format={(v) => v.toFixed(1)} onChange={(repeat) => set({ repeat })} />
          {c.by === "piece" && (
            <Slider label="Spread 每块渐变" value={c.spread} min={0} max={1} step={0.01} format={pct} onChange={(spread) => set({ spread })} />
          )}
        </>
      )}
    </div>
  );
}

/**
 * Material category (材质) of every part section. Materials are still images; motion is in Animation.
 * Natural / Pearl 珍珠 / Dream 梦境 / Glitch 故障, each with its own settings, stored in spec.parts[part].material.
 */
function MaterialControls({ part }: { part: PartName }) {
  const [m, set] = useLayer(part, "material");
  // Nested settings start from the latest store state so quick successive changes don't undo each other.
  const latest = () => usePlant.getState().spec.parts[part].material;
  const setType = (type: MaterialType) => set({ type });
  const setPearl = (patch: Partial<PearlSpec>) => set({ pearl: { ...latest().pearl, ...patch } });
  const setDream = (patch: Partial<DreamSpec>) => set({ dream: { ...latest().dream, ...patch } });
  const setGlitch = (patch: Partial<GlitchSpec>) => set({ glitch: { ...latest().glitch, ...patch } });
  const setPattern = (patch: Partial<PatternSpec>) => set({ pattern: { ...latest().pattern, ...patch } });
  return (
    <>
      <Choice
        label="Style 风格"
        value={m.type}
        onChange={setType}
        options={[
          { value: "natural", label: "Natural 自然" },
          { value: "pearl", label: "Pearl 珍珠" },
          { value: "dream", label: "Dream 梦境" },
          { value: "glitch", label: "Glitch 故障" },
          { value: "halftone", label: "Halftone 网点" },
          { value: "dither", label: "Dither 抖动" },
          { value: "paint", label: "Paint 绘画" },
          { value: "ink", label: "Ink 水墨" },
          { value: "pixel", label: "Pixel 像素" },
          { value: "ps1", label: "PS1" },
        ]}
      />
      {isLook(m.type) && <LookControls type={m.type} l={m.look} set={(patch) => set({ look: { ...latest().look, ...patch } })} />}
      {(m.type === "natural" || isLook(m.type)) && (
        <>
          <Slider label="Translucency 透光" value={m.translucency} min={0} max={1} step={0.01} format={pct} onChange={(translucency) => set({ translucency })} />
          <Slider label="Iridescence 虹彩" value={m.iridescence} min={0} max={1} step={0.01} format={pct} onChange={(iridescence) => set({ iridescence })} />
          <Slider label="Sheen 绒面" value={m.sheen} min={0} max={1} step={0.01} format={pct} onChange={(sheen) => set({ sheen })} />
          {m.sheen > 0 && <ColorPicker label="Sheen Color 绒面颜色" value={m.sheenColor} onChange={(sheenColor) => set({ sheenColor })} />}
          {m.translucency > 0 && <p className="hint">Translucency shows when light comes from behind: turn the view toward the light.</p>}
          <PatternControls p={m.pattern} set={setPattern} />
        </>
      )}
      {m.type === "pearl" && <PearlControls p={m.pearl} set={setPearl} />}
      {m.type === "dream" && <DreamControls d={m.dream} set={setDream} halo={part !== "stem"} />}
      {m.type === "glitch" && <GlitchControls g={m.glitch} set={setGlitch} />}
    </>
  );
}

const LOOK_HINT: Record<LookType, string> = {
  halftone: "Printed look: CMYK dots on paper.",
  dither: "Ordered dots in a few tones between Ink (dark) and Paper (light).",
  paint: "Shading in a few bands with brush-like edges and streaks.",
  ink: "Dark outline where the surface turns away, flat color washed onto paper.",
  pixel: "Flat facets snapped to a coarse pixel grid, fewer colors.",
  ps1: "Wobbly vertices on a ~240-line grid, 15-bit color.",
};
const LOOK_SIZE: Partial<Record<LookType, string>> = {
  halftone: "Dot Size 网点大小",
  dither: "Cell 颗粒大小",
  pixel: "Pixel Size 像素大小",
};

/** Drawn looks (scene/look.ts): halftone … ps1. They sit on top of Natural, so its settings follow below. */
function LookControls({ type, l, set }: { type: LookType; l: LookSpec; set: (patch: Partial<LookSpec>) => void }) {
  const size = LOOK_SIZE[type];
  return (
    <div className="subgroup">
      <p className="hint">{LOOK_HINT[type]}</p>
      {size && <Slider label={size} value={l.size} min={2} max={24} step={1} format={(v) => `${v} px`} onChange={(v) => set({ size: v })} />}
      {type !== "halftone" && type !== "ps1" && (
        <Slider label="Levels 色阶" value={l.levels} min={2} max={16} step={1} format={(v) => String(v)} onChange={(levels) => set({ levels })} />
      )}
      {type === "ink" && <Slider label="Outline 描边" value={l.outline} min={0} max={1} step={0.01} format={pct} onChange={(outline) => set({ outline })} />}
      {(type === "halftone" || type === "dither" || type === "paint" || type === "ink") && (
        <ColorPicker label="Paper 纸色" value={l.paper} onChange={(paper) => set({ paper })} />
      )}
      {(type === "halftone" || type === "dither" || type === "ink") && <ColorPicker label="Ink 墨色" value={l.ink} onChange={(ink) => set({ ink })} />}
    </div>
  );
}

/** Natural → Pattern 图案: a 3D pattern through the part (scene/surface.ts). */
function PatternControls({ p, set }: { p: PatternSpec; set: (patch: Partial<PatternSpec>) => void }) {
  return (
    <div className="subgroup">
      <Choice
        label="Pattern 图案"
        value={p.type}
        onChange={(type) => set({ type })}
        options={[
          { value: "none", label: "None 无" },
          { value: "noise", label: "Noise 噪声" },
          { value: "cells", label: "Cells 细胞" },
          { value: "spots", label: "Spots 斑点" },
          { value: "scales", label: "Scales 鳞片" },
          { value: "cracks", label: "Cracks 龟裂" },
          { value: "marble", label: "Marble 大理石" },
          { value: "wood", label: "Wood 木纹" },
        ]}
      />
      {p.type !== "none" && (
        <>
          <Slider label="Scale 密度" value={p.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => set({ scale })} />
          <ColorPicker label="Color 图案颜色" value={p.color} onChange={(color) => set({ color })} />
          <Slider label="Amount 颜色强度" value={p.amount} min={0} max={1} step={0.01} format={pct} onChange={(amount) => set({ amount })} />
          <Slider label="Bump 凹凸" value={p.bump} min={0} max={1} step={0.01} format={pct} onChange={(bump) => set({ bump })} />
          <Slider label="Holes 镂空" value={p.holes} min={0} max={1} step={0.01} format={pct} onChange={(holes) => set({ holes })} />
          <Slider label="Depth 体积深度" value={p.depth} min={0} max={1} step={0.01} format={pct} onChange={(depth) => set({ depth })} />
          <Slider label="Fade 褪色" value={p.fade} min={0} max={1} step={0.01} format={pct} onChange={(fade) => set({ fade })} />
          <Slider label="Glow 发光" value={p.glow} min={0} max={1} step={0.01} format={pct} onChange={(glow) => set({ glow })} />
          <Slider label="Flow 流动" value={p.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />
          <p className="hint">The pattern runs through the part like a solid material. Depth lets it glow from inside; Fade makes it see-through; Flow lets it drift.</p>
        </>
      )}
    </div>
  );
}

/**
 * Animation category (动画): the part picks ONE motion, which moves only this part.
 * Pattern motion is only offered for materials that have a pattern (Dream, Glitch).
 */
function AnimationControls({ part }: { part: PartName }) {
  const [a, set] = useLayer(part, "animation");
  const material = usePlant((st) => st.spec.parts[part].material.type);
  const hasPattern = material === "dream" || material === "glitch";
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
      {part === "stem" && type === "sway" && <p className="hint">The whole plant sways with the stem, so parts stay attached.</p>}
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

/** Whole-plant animation (整体动画): glitch tearing shared by every part, on top of each part's own motion. */
function PlantAnimationControls() {
  const p = usePlant((st) => st.spec.plantAnimation);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof p>) => update("plantAnimation", patch);
  return (
    <>
      <Slider label="Glitch 整体故障" value={p.glitch} min={0} max={1} step={0.01} format={pct} onChange={(glitch) => set({ glitch })} />
      {p.glitch > 0 && (
        <>
          <Slider label="Glitch Bands 撕裂条高度" value={p.glitchBlock} min={0} max={1} step={0.01} format={pct} onChange={(glitchBlock) => set({ glitchBlock })} />
          <Slider label="Speed 速度" value={p.speed} min={0} max={1} step={0.01} format={pct} onChange={(speed) => set({ speed })} />
        </>
      )}
      <p className="hint">Tears every part together, on top of each part's own Animation.</p>
    </>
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
      <Slider label="Highlight Size 高光大小" value={p.highlightSize} min={0.05} max={0.7} step={0.01} format={pct} onChange={(highlightSize) => set({ highlightSize })} />
      <Slider label="Softness 柔和度" value={p.softness} min={0} max={1} step={0.01} format={pct} onChange={(softness) => set({ softness })} />
      <Slider label="Rim 边缘光" value={p.rim} min={0} max={1} step={0.01} format={pct} onChange={(rim) => set({ rim })} />
      <Slider label="Light Angle 光源方向" value={p.lightAngle} min={0} max={360} step={1} format={deg} onChange={(lightAngle) => set({ lightAngle })} />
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
      <ColorPicker label="Dark 暗灰" value={g.dark} onChange={(dark) => set({ dark })} />
      <ColorPicker label="Mid 中灰" value={g.mid} onChange={(mid) => set({ mid })} />
      <ColorPicker label="Light 亮色" value={g.light} onChange={(light) => set({ light })} />
      <ColorPicker label="Accent 1 强调色" value={g.accent} onChange={(accent) => set({ accent })} />
      <ColorPicker label="Accent 2 强调色" value={g.accent2} onChange={(accent2) => set({ accent2 })} />
      <Slider label="Levels 灰阶层数" value={g.levels} min={2} max={6} step={1} format={(v) => String(v)} onChange={(levels) => set({ levels })} />
      <Slider label="Stripes 竖条纹" value={g.stripes} min={0} max={1} step={0.01} format={pct} onChange={(stripes) => set({ stripes })} />
      <Slider label="Stripe Width 条纹宽度" value={g.stripeWidth} min={2} max={12} step={0.5} format={(v) => `${v}px`} onChange={(stripeWidth) => set({ stripeWidth })} />
      <Slider label="Block Height 色块高度" value={g.block} min={0} max={1} step={0.01} format={pct} onChange={(block) => set({ block })} />
      <Slider label="Accents 强调色量" value={g.accents} min={0} max={1} step={0.01} format={pct} onChange={(accents) => set({ accents })} />
      <Slider label="Grain 颗粒" value={g.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
    </>
  );
}

/** Scene 场景: background and ground (not part of the plant). */
function SceneControls() {
  const sc = usePlant((st) => st.spec.scene);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof sc>) => update("scene", patch);
  return (
    <>
      <ColorPicker label="Background 背景" value={sc.background} onChange={(background) => set({ background })} />
      <Choice
        label="Ground 地面"
        value={sc.ground ? "on" : "off"}
        onChange={(v) => set({ ground: v === "on" })}
        options={[
          { value: "on", label: "Show 显示" },
          { value: "off", label: "Hide 隐藏" },
        ]}
      />
    </>
  );
}

function EffectControls() {
  const e = usePlant((st) => st.spec.effect);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof e>) => update("effect", patch);
  const rampNames = ["1 暗部 dark", "2", "3", "4", "5 亮部 bright"];
  return (
    <>
      <Choice
        label="Effect 后期效果"
        value={e.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "none", label: "None 无" },
          { value: "dream", label: "Dream 梦境" },
        ]}
      />
      {e.mode === "dream" && (
        <>
          <p className="hint">Blurs the picture, then recolors it by brightness with the ramp below.</p>
          <RampEditor label="Ramp" colors={e.ramp} names={rampNames} onChange={(ramp) => set({ ramp })} />
          <Slider label="Blur 模糊" value={e.blur} min={0} max={1} step={0.01} format={pct} onChange={(blur) => set({ blur })} />
          <Slider label="Contrast 对比度" value={e.contrast} min={0.5} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(contrast) => set({ contrast })} />
          <Slider label="Offset 偏移" value={e.offset} min={-0.5} max={0.5} step={0.01} format={(v) => v.toFixed(2)} onChange={(offset) => set({ offset })} />
          <Slider label="Repeat 色带重复" value={e.repeat} min={1} max={4} step={0.1} format={(v) => v.toFixed(1)} onChange={(repeat) => set({ repeat })} />
          <Slider label="Fringe 色散" value={e.aberration} min={0} max={1} step={0.01} format={pct} onChange={(aberration) => set({ aberration })} />
          <Slider label="Grain 颗粒" value={e.grain} min={0} max={1} step={0.01} format={pct} onChange={(grain) => set({ grain })} />
        </>
      )}
    </>
  );
}

/** The part sections, in panel order (01 – 05). Each gets the same four categories (PartSection). */
interface PartSectionDef {
  part: PartName;
  en: string;
  zh: string;
  open?: boolean;
  Shape: () => ReactNode; // the part's own shape controls (top of Form)
  also: string; // other meshes these settings cover
}
const PART_SECTIONS: PartSectionDef[] = [
  { part: "stem", en: "Stem", zh: "茎", open: true, Shape: StemControls, also: " (also receptacles 花托)" },
  { part: "leaves", en: "Leaves", zh: "叶", Shape: LeafControls, also: "" },
  { part: "petals", en: "Petals", zh: "花瓣", open: true, Shape: PetalControls, also: "" },
  { part: "center", en: "Flower Center", zh: "花心", open: true, Shape: CenterControls, also: "" },
  { part: "sepals", en: "Sepals & Buds", zh: "萼片与花蕾", Shape: SepalControls, also: " (also buds 花蕾)" },
];

export default function Panel() {
  const reset = usePlant((st) => st.reset);
  return (
    <aside className="panel">
      <div className="panel-head">
        <h1>Flower Builder</h1>
        <button type="button" className="ghost" onClick={reset}>Reset 重置</button>
      </div>
      {PART_SECTIONS.map((sec, i) => (
        <PartSection key={sec.part} num={String(i + 1).padStart(2, "0")} {...sec} />
      ))}
      <Section num="06" en="Architecture" zh="整体结构" open>
        <ArchitectureControls />
      </Section>
      <Section num="07" en="Whole Plant Animation" zh="整体动画">
        <PlantAnimationControls />
      </Section>
      <Section num="08" en="Scene" zh="场景">
        <SceneControls />
      </Section>
      <Section num="09" en="Effect" zh="后期效果" open>
        <EffectControls />
      </Section>
    </aside>
  );
}
