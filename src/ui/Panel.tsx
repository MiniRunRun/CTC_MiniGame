// Slider panel: one collapsible section per flower part (see docs/GAME_DESIGN.md).
// Every section has working controls. Shape groups have a "Drawn 手绘" option that opens a drawing pad.
import { AuraEditor } from "./AuraEditor";
import { GlitchFxEditor } from "./GlitchFxEditor";
import { createContext, useContext, type ReactNode } from "react";
/** True inside the player site's part forms (PartForm): settings that the garden sets by care are left out there. */
const PlayerForm = createContext(false);
import { usePlant } from "../state/store";
import { Choice, ColorPicker, More, RampEditor, Slider, cm, deg, mm, pct } from "./controls";
import DrawPad from "./DrawPad";
import { petalWidth } from "../plant/petal";
import { leafWidth } from "../plant/leaf";
import { budWidth, sepalWidth } from "../plant/sepal";
import { AnimationEditor, ColorEditor, MaterialEditor, MonoSliders } from "./MaterialEditors";
import ModeTabs, { goTo } from "./ModeTabs";
import { useLab } from "../lab/labStore";
import { MaskControls } from "../lab/LabPanel";
import { AURA_DEFAULT, GRASS_DEFAULT, GRASS_FORMS, GLITCH_FX_DEFAULT, GRASS_LOOK_DEFAULT, LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, MONO_DEFAULT, WIND_DEFAULT, buildPreset } from "../plant/spec";
import type { MonoSpec, PatternType } from "../plant/spec";
import type { GrassLookSpec } from "../plant/spec";
import type { BuildPreset, PartLayer, PartName, PartsSpec } from "../plant/spec";
import PlantTypeCard from "./PlantTypeCard";
import LeafPoseControls from "./LeafPoseControls";
import { GrowthControls, PartGrowth } from "./GrowthPanel";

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
        <MixControls part={props.part} />
      </Category>
      <Category en="Animation" zh="动画">
        <AnimationControls part={props.part} />
      </Category>
      <Category en="Growing State" zh="生长状态">
        <PartGrowth part={props.part} />
      </Category>
    </Section>
  );
}

function StemControls() {
  const player = useContext(PlayerForm);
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
      {!player && s.shape !== "straight" && (
        <Slider label="Bend 弯曲度" value={s.bend} min={0} max={1} step={0.01} format={pct} onChange={(bend) => set({ bend })} />
      )}
      {/* ranges widened for the big plants (palm trunks, 2026-12-10): length 2 → 4 m, thickness 0.08 → 0.2 */}
      {!player && <Slider label="Length 长度" value={s.length} min={0.1} max={4} step={0.01} format={cm} onChange={(length) => set({ length })} />}
      {!player && <Slider label="Thickness 粗细" value={s.thickness} min={0.003} max={0.2} step={0.001} format={mm} onChange={(thickness) => set({ thickness })} />}
      {/* Player site (2026-12-11): a plant leans toward the sun and downwind in the garden, it isn't designed to */}
      {!player && <Slider label="Lean 倾斜" value={s.lean} min={0} max={60} step={1} format={deg} onChange={(lean) => set({ lean })} />}
      {!player && <Slider label="Direction 生长方向" value={s.leanDirection} min={0} max={360} step={1} format={deg} onChange={(leanDirection) => set({ leanDirection })} />}
      <ColorPicker label="Color 颜色" value={s.color} onChange={(color) => set({ color })} />
      {!player && <Slider label="Branching 分枝数量" value={s.branches} min={1} max={6} step={1} onChange={(branches) => set({ branches })} />}
      {!player && mode !== "branched" && mode !== "tree" && mode !== "crown" && <p className="hint">Branching is used by the Branched Flower and Tree architectures (07).</p>}
      {mode === "crown" && <p className="hint">Crown: Branching = the number of flower / fruit bunches.</p>}
    </>
  );
}

function LeafControls() {
  const player = useContext(PlayerForm); // Construct: sizes, counts and angles are grown in the garden
  const [l, set] = useLayer("leaves", "shape");
  const spec = usePlant((st) => st.spec);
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
          { value: "succulent", label: "Succulent 肉质厚叶" },
          { value: "compound", label: "Compound 羽状复叶" },
          { value: "frond", label: "Frond 棕榈羽叶" },
          { value: "fern", label: "Fern 蕨叶" },
          { value: "paddle", label: "Paddle 桨叶" },
          DRAWN,
        ]}
      />
      {l.shape === "drawn" && (
        <DrawPad width={(v) => leafWidth("drawn", v, l.drawn)} color={l.color} onDraw={(drawn) => set({ drawn })} />
      )}
      {!player && <Slider label="Number 叶片数量" value={l.count} min={0} max={60} step={1} onChange={(count) => set({ count })} />}
      {!player && <Slider label="Size 大小" value={l.size} min={0.04} max={1.8} step={0.005} format={cm} onChange={(size) => set({ size })} />}
      <Choice
        label="Arrangement 排列"
        value={l.arrangement}
        onChange={(arrangement) => set({ arrangement })}
        options={[
          { value: "alternate", label: "Alternate 互生" },
          { value: "opposite", label: "Opposite 对生" },
          { value: "whorled", label: "Whorled 轮生" },
          { value: "rosette", label: "Rosette 莲座" },
          { value: "crown", label: "Crown 顶生叶冠" },
        ]}
      />
      {!player && <Slider label="Angle 生长角度" value={l.angle} min={15} max={90} step={1} format={deg} onChange={(angle) => set({ angle })} />}
      <ColorPicker label="Color 颜色" value={l.color} onChange={(color) => set({ color })} />
      <LeafPoseControls spec={spec} setLeaves={set} />
      <Slider label="Eaten when dying 枯死时虫洞" value={l.damage ?? 0.7} min={0} max={1} step={0.05} format={pct} onChange={(damage) => set({ damage })} />
    </>
  );
}

function SepalControls() {
  const player = useContext(PlayerForm); // Construct: sizes, counts and angles are grown in the garden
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
      {!player && <Slider label="Bud Count 花蕾数量" value={sp.budCount} min={0} max={8} step={1} onChange={(budCount) => set({ budCount })} />}
      <ColorPicker label="Color 颜色" value={sp.color} onChange={(color) => set({ color })} />
    </>
  );
}

function FruitControls() {
  const [f, set] = useLayer("fruit", "shape");
  return (
    <>
      <Slider label="Number 果实数量" value={f.count} min={0} max={20} step={1} format={(n) => (n === 0 ? "0 · none 无" : String(n))} onChange={(count) => set({ count })} />
      <Choice
        label="Shape 形状"
        value={f.shape}
        onChange={(shape) => set({ shape })}
        options={[
          { value: "round", label: "Round 圆果" },
          { value: "pepper", label: "Pepper 辣椒形" },
          { value: "long", label: "Long 长条" },
        ]}
      />
      <Slider label="Size 大小" value={f.size} min={0.01} max={0.3} step={0.005} format={cm} onChange={(size) => set({ size })} />
      <Slider label="Width 粗细" value={f.width} min={0.4} max={2.5} step={0.01} format={pct} onChange={(width) => set({ width })} />
      <Slider label="Curve 弯曲" value={f.curve} min={0} max={1} step={0.01} format={pct} onChange={(curve) => set({ curve })} />
      <Slider label="Hang 下垂" value={f.hang} min={0} max={1} step={0.01} format={pct} onChange={(hang) => set({ hang })} />
      <ColorPicker label="Color 颜色" value={f.color} onChange={(color) => set({ color })} />
      <Slider
        label="Husk 宿萼"
        value={f.husk}
        min={0}
        max={1}
        step={0.01}
        format={(v) => (v < 0.02 ? "none 无" : v < 0.3 ? `${Math.round(v * 100)}% · cap 果蒂` : v < 0.98 ? `${Math.round(v * 100)}% · open lantern 半开灯笼` : "closed lantern 闭合灯笼")}
        onChange={(husk) => set({ husk })}
      />
      {f.husk > 0.01 && <ColorPicker label="Husk Color 宿萼颜色" value={f.huskColor} onChange={(huskColor) => set({ huskColor })} />}
      <p className="hint">Fruits hang along the middle of the stem. Color → Along with the ramp = unripe → ripe 生 → 熟.</p>
    </>
  );
}

export function ArchitectureControls() {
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
          { value: "none", label: "None 无花 (ferns)" },
          { value: "tree", label: "Tree 树" },
          { value: "crown", label: "Crown 叶冠 (palm, banana)" },
        ]}
      />
      {a.mode === "crown" && (
        <>
          <Slider label="Flowers 花朵数量" value={a.flowers} min={1} max={30} step={1} onChange={(flowers) => set({ flowers })} />
          <Slider label="Bunch length 花序梗长" value={a.bunchLength ?? 0.6} min={0.03} max={1.6} step={0.01} format={cm} onChange={(bunchLength) => set({ bunchLength })} />
          <Slider label="Bunch hang 花序下垂" value={a.bunchHang ?? 0.8} min={0} max={1} step={0.01} format={pct} onChange={(bunchHang) => set({ bunchHang })} />
          <p className="hint">Every leaf grows in a crown at the top of the trunk; flowers, buds and fruits sit on the bunches (01 Stem → Branching).</p>
        </>
      )}
      {(a.mode === "spike" || a.mode === "cluster") && (
        <Slider label="Flowers 花朵数量" value={a.flowers} min={3} max={30} step={1} onChange={(flowers) => set({ flowers })} />
      )}
      {a.mode === "branched" && <p className="hint">Set the number of branches in 01 Stem → Branching.</p>}
      {a.mode === "tree" && <p className="hint">The stem is the trunk. 01 Stem → Branching = number of limbs (each forks in two). Leaves spread over the limbs unless Arrangement is Rosette or Crown.</p>}
    </>
  );
}

function PetalControls() {
  const player = useContext(PlayerForm); // Construct: sizes, counts and angles are grown in the garden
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
      <Slider
        label="Number 数量"
        value={p.count}
        min={0}
        max={24}
        step={1}
        format={(n) => (n === 0 ? "0 · none 无花瓣" : n === 1 ? "1 · spathe 佛焰苞" : String(n))}
        onChange={(count) => set({ count })}
      />
      {p.count > 1 && (
        <Choice
          label="Symmetry 对称"
          value={p.symmetry}
          onChange={(symmetry) => set({ symmetry })}
          options={[
            { value: "radial", label: "Radial 辐射对称" },
            { value: "bilateral", label: "Bilateral 两侧对称 (lip 唇瓣)" },
          ]}
        />
      )}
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
      {!player && <Slider label="Size 大小" value={p.size} min={0.05} max={0.4} step={0.005} format={cm} onChange={(size) => set({ size })} />}
      <Slider label="Curvature 弯曲程度" value={p.curvature} min={-1} max={1} step={0.01} format={pct} onChange={(curvature) => set({ curvature })} />
      {!player && <Slider label="Spread 张开角度" value={p.spread} min={10} max={120} step={1} format={deg} onChange={(spread) => set({ spread })} />}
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


/** Color for one part (Material category). */
function ColorControls({ part }: { part: PartName }) {
  const [c, set] = useLayer(part, "color");
  const style = usePlant((st) => st.spec.parts[part].material.type);
  const build = usePlant((st) => st.spec.parts[part].build.mode);
  return <ColorEditor c={c} set={set} style={style} build={build} />;
}

/** Material Style for one part (Material category); stored in spec.parts[part].material. */
function MaterialControls({ part }: { part: PartName }) {
  const [m, set] = useLayer(part, "material");
  const setPart = usePlant((st) => st.setPart);
  // Leaf photo → this part's Form outline (switches the shape to Drawn 手绘).
  const onOutline = (drawn: number[]) => {
    if (part === "leaves" || part === "petals") setPart(part, "shape", { shape: "drawn", drawn });
    else if (part === "sepals") setPart("sepals", "shape", { shape: "drawn", drawnSepal: drawn });
  };
  return <MaterialEditor m={m} set={set} latest={() => usePlant.getState().spec.parts[part].material} halo={part !== "stem"} blade={part === "leaves" || part === "petals" || part === "sepals"} petal={part === "petals"} onOutline={onOutline} />;
}

/** Material → Mix 融合: a second material laid over this part by a mask (made in the Lab, scene/mix.ts). */
function MixControls({ part }: { part: PartName }) {
  const [mix, set] = useLayer(part, "mix");
  const loadFrom = useLab((s) => s.loadFrom);
  return (
    <div className="subgroup">
      <Choice
        label="Mix 融合 (second material)"
        value={mix.on ? "on" : "off"}
        onChange={(v) => set({ on: v === "on" })}
        options={[
          { value: "off", label: "Off 关" },
          { value: "on", label: "On 开" },
        ]}
      />
      {mix.on && <MaskControls mix={mix} set={set} />}
      {/* Material B can be styled right here too (owner, 2026-12-10: "edit the second material in Construct"); the
          Lab stays for the full specimen view */}
      {mix.on && (
        <More id="mix-b" label="Material B 第二材质">
          <MaterialEditor m={mix.material} set={(patch) => set({ material: { ...usePlant.getState().spec.parts[part].mix.material, ...patch } })}
            latest={() => usePlant.getState().spec.parts[part].mix.material} halo={false} blade={false} />
          <ColorEditor c={mix.color} set={(patch) => set({ color: { ...usePlant.getState().spec.parts[part].mix.color, ...patch } })}
            style={mix.material.type} build={usePlant.getState().spec.parts[part].build.mode} />
        </More>
      )}
      <div className="presets">
        <button type="button" className="ghost" onClick={() => { loadFrom(part); goTo("lab"); }}>
          Edit in Lab 在实验室编辑 →
        </button>
      </div>
      {mix.on && <p className="hint">Material B is {mix.material.type}: style it under Material B, or in the Lab.</p>}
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
  return (
    <AnimationEditor
      a={a}
      set={set}
      hasPattern
      hint={part === "stem" && a.type === "sway" ? "The whole plant sways with the stem, so parts stay attached." : undefined}
    />
  );
}

/** Whole-plant animation (整体动画): glitch tearing shared by every part, on top of each part's own motion. */
function PlantAnimationControls() {
  const p = usePlant((st) => st.spec.plantAnimation);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof p>) => update("plantAnimation", patch);
  return (
    <>
      <Slider label="Wind 风" value={p.wind ?? WIND_DEFAULT.wind} min={0} max={1} step={0.01} format={pct} onChange={(wind) => set({ wind })} />
      {(p.wind ?? WIND_DEFAULT.wind) > 0 && (
        <>
          <Slider label="Wind Speed 风速" value={p.windSpeed ?? WIND_DEFAULT.windSpeed} min={0} max={1} step={0.01} format={pct} onChange={(windSpeed) => set({ windSpeed })} />
          <Slider label="Wind Direction 风向" value={p.windDir ?? WIND_DEFAULT.windDir} min={0} max={360} step={5} format={(v) => `${v}°`} onChange={(windDir) => set({ windDir })} />
        </>
      )}
      <p className="hint">Gusts run through the plant: the stem leans downwind, leaves and petals flap on their stalks.</p>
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


/** Scene 场景: background and ground (not part of the plant). */
function SceneControls() {
  const sc = usePlant((st) => st.spec.scene);
  const update = usePlant((st) => st.update);
  const set = (patch: Partial<typeof sc>) => update("scene", patch);
  return (
    <>
      <Choice
        label="World 世界"
        value={sc.world ?? "natural"}
        onChange={(world) => set({ world })}
        options={[
          { value: "natural", label: "Natural 自然" },
          { value: "white", label: "White 全白" },
        ]}
      />
      {sc.world === "white" && <p className="hint">Ground, grass, backdrop and haze all white; only the plant keeps its colors.</p>}
      <Choice
        label="Light 光影"
        value={sc.light ?? "soft"}
        onChange={(light) => set({ light })}
        options={[
          { value: "soft", label: "Soft 柔光" },
          { value: "cinema", label: "Cinema 电影光" },
        ]}
      />
      <Slider label="Environment 环境光" value={sc.lightEnv ?? 1} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(lightEnv) => set({ lightEnv })} />
      {sc.light === "cinema" && (
        <>
          <Slider label="Darkness 暗部" value={sc.lightDark ?? LIGHT_DARK_DEFAULT} min={0} max={1} step={0.01} format={pct} onChange={(lightDark) => set({ lightDark })} />
          <Slider label="Warm / cool 冷暖对比" value={sc.lightWarm ?? LIGHT_WARM_DEFAULT} min={0} max={1} step={0.01} format={pct} onChange={(lightWarm) => set({ lightWarm })} />
          <p className="hint">No light from everywhere: a low warm sun from one side, a cool fill from the other, so the shadow side really goes dark. With Photo Look on it also deepens crevices, vignette and grain. Pearl / Dream / Glitch / Hydra light themselves and don't change.</p>
        </>
      )}
      <Choice
        label="Photo Look 照片感"
        value={sc.photo === false ? "off" : "on"}
        onChange={(v) => set({ photo: v === "on" })}
        options={[
          { value: "on", label: "On 开" },
          { value: "off", label: "Off 关" },
        ]}
      />
      {sc.photo !== false && (
        <>
          {sc.world !== "white" && (
          <Choice
            label="Backdrop 背景"
            value={sc.backdrop ?? "garden"}
            onChange={(backdrop) => set({ backdrop })}
            options={[
              { value: "garden", label: "Garden 花园虚化" },
              { value: "plain", label: "Plain 纯色" },
            ]}
          />
          )}
          <p className="hint">Depth of field, soft shadows in crevices, haze, lens vignette. Only with Natural / Pearl materials and no screen effect.</p>
        </>
      )}
      {sc.world !== "white" && (
        <ColorPicker label="Background 背景" value={sc.background} onChange={(background) => set({ background })} />
      )}
      <Choice
        label="Ground 地面"
        value={sc.ground ? "on" : "off"}
        onChange={(v) => set({ ground: v === "on" })}
        options={[
          { value: "on", label: "Show 显示" },
          { value: "off", label: "Hide 隐藏" },
        ]}
      />
      {sc.ground && <GrassControls />}
    </>
  );
}

/** Grass 草坪: show / hide, how much, blade form 形态 and material 材质 (scene/grass.ts). */
function GrassControls() {
  const sc = usePlant((st) => st.spec.scene);
  const update = usePlant((st) => st.update);
  const look = sc.grassLook ?? GRASS_LOOK_DEFAULT;
  const setLook = (patch: Partial<GrassLookSpec>) => update("scene", { grassLook: { ...look, ...patch } });
  const shown = sc.grassOn !== false;
  const form = Object.entries(GRASS_FORMS).find(([, f]) => (Object.keys(f.look) as (keyof typeof f.look)[]).every((k) => f.look[k] === look[k]))?.[0] ?? "";
  const white = sc.world === "white";
  return (
    <>
      <Choice
        label="Grass 草坪"
        value={shown ? "on" : "off"}
        onChange={(v) => update("scene", { grassOn: v === "on" })}
        options={[
          { value: "on", label: "Show 显示" },
          { value: "off", label: "Hide 隐藏" },
        ]}
      />
      {shown && (
        <>
          <p className="hint">Tufts of grass on the soil, swaying with the wind. Only with Natural / Pearl materials.</p>
          <Slider label="Amount 数量" value={sc.grass ?? GRASS_DEFAULT} min={0.05} max={1} step={0.05} format={pct} onChange={(grass) => update("scene", { grass })} />
          <Category en="Grass Form" zh="草的形态" open>
            <Choice
              label="Form 形态"
              value={form}
              onChange={(k) => setLook(GRASS_FORMS[k].look)}
              options={Object.entries(GRASS_FORMS).map(([value, f]) => ({ value, label: f.label }))}
            />
            <Slider label="Height 高度" value={look.height} min={0.3} max={2.5} step={0.05} format={(x) => `×${x.toFixed(2)}`} onChange={(height) => setLook({ height })} />
            <Slider label="Width 宽度" value={look.width} min={0.3} max={3} step={0.05} format={(x) => `×${x.toFixed(2)}`} onChange={(width) => setLook({ width })} />
            <Slider label="Curl 弯曲" value={look.curl} min={0} max={2} step={0.05} format={(x) => `×${x.toFixed(2)}`} onChange={(curl) => setLook({ curl })} />
            <Slider label="Tip 叶尖 (pointed 尖 → round 圆)" value={look.tip} min={0} max={1} step={0.05} format={pct} onChange={(tip) => setLook({ tip })} />
          </Category>
          <Category en="Grass Material" zh="草的材质" open>
            {white ? (
              <p className="hint">White world: the grass is white. Switch World to Natural for colors.</p>
            ) : (
              <>
                <ColorPicker label="Root 根部颜色" value={look.base} onChange={(base) => setLook({ base })} />
                <ColorPicker label="Tip 叶尖颜色" value={look.tipColor} onChange={(tipColor) => setLook({ tipColor })} />
                <Slider label="Dry 枯黄" value={look.dry} min={0} max={1} step={0.02} format={pct} onChange={(dry) => setLook({ dry })} />
              </>
            )}
            <Slider label="Gloss 光泽" value={look.gloss} min={0} max={1} step={0.05} format={pct} onChange={(gloss) => setLook({ gloss })} />
            <Slider label="Glow 透光" value={look.glow} min={0} max={1} step={0.05} format={pct} onChange={(glow) => setLook({ glow })} />
          </Category>
        </>
      )}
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
          { value: "mono", label: "Mono 黑白照片" },
          { value: "glitch", label: "Glitch 故障画面" },
          { value: "aura", label: "Aura 光晕" },
        ]}
      />
      {e.mode === "mono" && <MonoControls />}
      {e.mode === "aura" && <AuraEditor a={e.aura ?? AURA_DEFAULT} set={(p) => set({ aura: { ...(e.aura ?? AURA_DEFAULT), ...p } })} />}
      {e.mode === "glitch" && <GlitchFxEditor g={e.glitch ?? GLITCH_FX_DEFAULT} set={(p) => set({ glitch: { ...(e.glitch ?? GLITCH_FX_DEFAULT), ...p } })} />}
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

/** Mono 黑白照片 screen effect settings, plus a one-click black-and-white pattern set for the whole plant. */
function MonoControls() {
  const e = usePlant((st) => st.spec.effect);
  const update = usePlant((st) => st.update);
  const m = e.mono ?? MONO_DEFAULT;
  const set = (patch: Partial<MonoSpec>) => update("effect", { mono: { ...m, ...patch } });
  return (
    <>
      <p className="hint">Black-and-white photo: whites glow into the dark around them, slight softness, film grain.</p>
      <button type="button" className="ghost" onClick={applyMonoPatterns}>Apply pattern set 一键黑白图案</button>
      <p className="hint">Gives every part a surface pattern (stripes on leaves, bands on petals, dots on the center, ikat on sepals, dashes on the stem), dark base, white print; black background, ground hidden.</p>
      <MonoSliders m={m} set={set} />
    </>
  );
}

/** One surface pattern per part, after the user's black-and-white reference. */
const MONO_SET: Record<PartName, { type: PatternType; scale: number; bleed?: number }> = {
  stem: { type: "bands", scale: 12 },
  leaves: { type: "stripes", scale: 5 },
  petals: { type: "bands", scale: 2.5 },
  center: { type: "dots", scale: 10 },
  sepals: { type: "zigzag", scale: 4, bleed: 0.5 },
  fruit: { type: "dots", scale: 8 },
};
function applyMonoPatterns() {
  const st = usePlant.getState();
  for (const part of Object.keys(MONO_SET) as PartName[]) {
    const cur = st.spec.parts[part].material;
    const set = MONO_SET[part];
    usePlant.getState().setPart(part, "material", {
      type: "natural",
      pattern: { ...cur.pattern, type: set.type, scale: set.scale, color: "#ffffff", amount: 1, sharp: 0.85, bleed: set.bleed ?? 0, map: "surface", holes: 0, fade: 0, depth: 0, glow: 0.15 },
    });
    // Dark base so the white print reads (Color: one dark grey).
    usePlant.getState().setPart(part, "color", { by: "along", ramp: ["#262626", "#3a3a3a"], repeat: 1 });
  }
  usePlant.getState().update("scene", { background: "#000000", ground: false });
}

/** The part sections, in panel order (01 – 05). Each gets the same four categories (PartSection). */
export interface PartSectionDef {
  part: PartName;
  en: string;
  zh: string;
  open?: boolean;
  Shape: () => ReactNode; // the part's own shape controls (top of Form)
  also: string; // other meshes these settings cover
}
export const PART_SECTIONS: PartSectionDef[] = [
  { part: "stem", en: "Stem", zh: "茎", open: true, Shape: StemControls, also: " (also receptacles 花托)" },
  { part: "leaves", en: "Leaves", zh: "叶", Shape: LeafControls, also: "" },
  { part: "petals", en: "Petals", zh: "花瓣", open: true, Shape: PetalControls, also: "" },
  { part: "center", en: "Flower Center", zh: "花心", open: true, Shape: CenterControls, also: "" },
  { part: "sepals", en: "Sepals & Buds", zh: "萼片与花蕾", Shape: SepalControls, also: " (also buds 花蕾)" },
  { part: "fruit", en: "Fruit", zh: "果实", Shape: FruitControls, also: " (also husks 宿萼)" },
];

/** Player site (src/play/): one part's Form 形态 (shape + build), without the section frame. */
export function PartForm({ part }: { part: PartName }) {
  const Shape = PART_SECTIONS.find((x) => x.part === part)!.Shape;
  return (
    <PlayerForm.Provider value={true}>
      <Shape />
      <BuildControls part={part} />
    </PlayerForm.Provider>
  );
}

/** Player site (src/play/): one part's Styling 风格 (color, material, mix). No Motion here (owner, 2026-12-10):
 *  per-part animation stays a Builder / Lab tool; a saved plant's animation still plays. */
export function PartStyle({ part }: { part: PartName }) {
  return (
    <>
      <ColorControls part={part} />
      <MaterialControls part={part} />
      <MixControls part={part} />
    </>
  );
}

export default function Panel() {
  const reset = usePlant((st) => st.reset);
  return (
    <aside className="panel">
      <ModeTabs />
      <div className="panel-head">
        <h1>Flower Builder</h1>
        <button type="button" className="ghost" onClick={reset}>Reset 重置</button>
      </div>
      <Section num="00" en="Plant Type" zh="植物种类" open>
        <PlantTypeCard />
      </Section>
      <Section num="00b" en="Growth" zh="生长" open>
        <GrowthControls />
      </Section>
      {PART_SECTIONS.map((sec, i) => (
        <PartSection key={sec.part} num={String(i + 1).padStart(2, "0")} {...sec} />
      ))}
      <Section num="07" en="Architecture" zh="整体结构" open>
        <ArchitectureControls />
      </Section>
      <Section num="08" en="Whole Plant Animation" zh="整体动画 · 风" open>
        <PlantAnimationControls />
      </Section>
      <Section num="09" en="Scene" zh="场景">
        <SceneControls />
      </Section>
      <Section num="10" en="Effect" zh="后期效果" open>
        <EffectControls />
      </Section>
    </aside>
  );
}
