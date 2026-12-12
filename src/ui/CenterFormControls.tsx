// Flower center form 花心形态 controls (plant/centerForm.ts): the center built from its parts — Body, Arrangement,
// Filament, Tip — plus Count / Length / Spread, the rest under More, the pistil last. No form on the spec = the plant
// family's own (auto); the first change copies that and edits it, Auto goes back.
import { useMemo } from "react";
import { Choice, More, Slider } from "./controls";
import { shapesOf, type CenterSpec, type PlantSpec } from "../plant/spec";
import { classify, CLASS_BY_ID } from "../plant/taxonomy";
import {
  CENTER_ARRANGEMENTS, CENTER_BODIES, CENTER_TIPS, CORONAS, FILAMENT_PATHS, NECTARIES, OVARIES, TIP_LOOKS, centerFormOf,
  type CenterArrangement, type CenterBody, type CenterForm, type CenterTip, type CoronaKind, type FilamentPath, type NectaryKind,
  type OvaryKind, type PistilKind, type TipLook,
} from "../plant/centerForm";

const ZH: Record<string, string> = {
  // body
  none: "无", disc: "圆盘", dome: "圆顶", cone: "圆锥", column: "柱", cup: "杯", tube: "雄蕊管", spadix: "肉穗",
  // arrangement
  ring: "单环", concentric: "同心环", phyllotaxis: "螺旋", sphere: "球面", helical: "螺旋上升",
  unilateral: "单侧", clusters: "分簇", pendant: "悬垂", fountain: "喷泉",
  // filament
  straight: "直", curved: "弯", recurved: "反卷", hooked: "弯钩", drooping: "下垂", twisted: "扭转", coiled: "卷曲", wispy: "发丝",
  // tip
  bead: "小球", oval: "椭圆", droplet: "水滴", teardrop: "泪滴", capsule: "胶囊", needle: "针", bilobed: "双瓣", bell: "钟", bud: "花苞",
  // pistil
  lobed: "裂片", plumose: "羽毛", split: "分叉",
  // new bodies / arrangements / filaments / tips
  pod: "莲蓬", funnel: "漏斗", fan: "扇形", eccentric: "偏心", tiered: "层叠", feathered: "羽状", branched: "分叉",
  gourd: "葫芦", bladder: "囊泡", beaded: "串珠", umbrella: "菌伞",
  // corona / ovary / nectary / tip look
  crown: "冠状", threads: "丝状", round: "球形", swollen: "膨大", bumps: "凸起", pits: "凹陷", grains: "颗粒",
  same: "同上", glass: "玻璃", pearl: "珍珠", gloss: "光泽", velvet: "丝绒", matte: "哑光",
};
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const opts = <T extends string>(list: readonly T[], zhOverride: Partial<Record<T, string>> = {}) =>
  list.map((v) => ({ value: v, label: `${cap(v)} ${zhOverride[v] ?? ZH[v] ?? ""}` }));
const f2 = (v: number) => v.toFixed(2);
const PISTILS: PistilKind[] = ["none", "bead", "lobed", "plumose", "split"];

export default function CenterFormControls({ spec, setCenter }: { spec: PlantSpec; setCenter: (patch: Partial<CenterSpec>) => void }) {
  const classId = useMemo(() => classify(shapesOf(spec))[0].cls.id, [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = spec.parts.center.shape;
  const edited = c.form;
  const f = centerFormOf(c, classId);
  const cls = CLASS_BY_ID[classId];
  const count = f.count ?? Math.round(c.density);
  const set = (patch: Partial<CenterForm>) => setCenter({ form: { ...f, count, ...patch } });
  const branching = f.branching ?? (f.filament === "branched" ? 2 : 0);
  const advancedNote = edited && (f.thickness !== 1 || f.tipSize !== 1 || f.twist !== 0 || (f.trail ?? 0) > 0 || branching > 0 || f.web) ? "changed 已调整" : undefined;
  const layersNote = [f.corona, f.ovary, f.nectary].some((v) => v && v !== "none") || (f.styles ?? 1) > 1 || (f.tipLook ?? "same") !== "same" ? "on 已开启" : undefined;
  return (
    <details className="category" open>
      <summary>
        Form 花心形态 <span className="zh">{edited ? "edited 已调整" : `auto · ${cls.zh}`}</span>
      </summary>
      <div className="category-body">
        <p className="hint">Build the center from its parts: what the middle is, where the filaments stand, how they run, what sits on the tips. 用部件搭出花心：中间是什么、花丝怎么排、怎么走、末端是什么。</p>
        <div className="presets">
          <button type="button" className={edited ? "ghost" : "ghost active"} onClick={() => setCenter({ form: undefined })}>
            Auto 自动 ({cls.zh})
          </button>
        </div>
        <Choice<CenterBody> label="Body 花托" value={f.body} options={opts(CENTER_BODIES)} onChange={(body) => set({ body })} />
        <Choice<CenterArrangement> label="Arrangement 排列" value={f.arrangement} options={opts(CENTER_ARRANGEMENTS, { dome: "半球" })} onChange={(arrangement) => set({ arrangement })} />
        <Choice<FilamentPath> label="Filament 花丝" value={f.filament} options={opts(FILAMENT_PATHS)} onChange={(filament) => set({ filament })} />
        <Choice<CenterTip> label="Tip 末端" value={f.tip} options={opts(CENTER_TIPS, { disc: "圆片" })} onChange={(tip) => set({ tip })} />
        <Slider label="Count 数量" value={count} min={0} max={400} step={1} onChange={(v) => set({ count: v })} />
        <Slider label="Length 长度" value={f.length} min={0.1} max={4} step={0.05} format={f2} onChange={(length) => set({ length })} />
        <Slider label="Spread 展开" value={f.spread} min={0} max={1.2} step={0.01} format={f2} onChange={(spread) => set({ spread })} />
        <More id="center-form" note={advancedNote}>
          <Slider label="Curl 弯曲" value={f.curl} min={-1} max={1} step={0.01} format={f2} onChange={(curl) => set({ curl })} />
          <Slider label="Thickness 粗细" value={f.thickness} min={0.2} max={5} step={0.05} format={f2} onChange={(thickness) => set({ thickness })} />
          <Slider label="Tip size 末端大小" value={f.tipSize} min={0.3} max={6} step={0.05} format={f2} onChange={(tipSize) => set({ tipSize })} />
          <Choice<"along" | "across">
            label="Tip faces 末端朝向"
            value={f.tipAcross ? "across" : "along"}
            options={[{ value: "along", label: "Along 顺着" }, { value: "across", label: "Across 横挂" }]}
            onChange={(v) => set({ tipAcross: v === "across" })}
          />
          <Slider label="Twist 扭转" value={f.twist} min={0} max={1} step={0.01} format={f2} onChange={(twist) => set({ twist })} />
          <Slider label="Irregular 不规则" value={f.irregular} min={0} max={1} step={0.01} format={f2} onChange={(irregular) => set({ irregular })} />
          <Slider label="Layers 层数" value={f.layers} min={1} max={6} step={1} onChange={(layers) => set({ layers })} />
          <Slider label="Trail 拖尾" value={f.trail ?? 0} min={0} max={4} step={0.05} format={f2} onChange={(trail) => set({ trail })} />
          <Slider label="Branching 分叉" value={branching} min={0} max={3} step={1} onChange={(v) => set({ branching: v })} />
          {branching > 0 && <Slider label="Forks 每次分几支" value={f.forks ?? 2} min={2} max={5} step={1} onChange={(forks) => set({ forks })} />}
          <Choice<"off" | "on">
            label="Web 连网"
            value={f.web ? "on" : "off"}
            options={[{ value: "off", label: "Off 无" }, { value: "on", label: "Joined 相连" }]}
            onChange={(v) => set({ web: v === "on" })}
          />
        </More>
        <More id="center-layers" label="Layers 结构层" note={layersNote}>
          <Choice<CoronaKind> label="Corona 副花冠" value={f.corona ?? "none"} options={opts(CORONAS, { ring: "环形", cup: "杯状" })} onChange={(corona) => set({ corona })} />
          <Choice<OvaryKind> label="Ovary 子房" value={f.ovary ?? "none"} options={opts(OVARIES, { lobed: "分瓣" })} onChange={(ovary) => set({ ovary })} />
          <Choice<NectaryKind> label="Nectary 蜜腺" value={f.nectary ?? "none"} options={opts(NECTARIES, { ring: "环状" })} onChange={(nectary) => set({ nectary })} />
          <Choice<TipLook> label="Tip look 末端材质" value={f.tipLook ?? "same"} options={opts(TIP_LOOKS)} onChange={(tipLook) => set({ tipLook })} />
        </More>
        <Choice<PistilKind> label="Pistil 雌蕊" value={f.pistil} options={opts(PISTILS, { bead: "球头" })} onChange={(pistil) => set({ pistil })} />
        {f.pistil !== "none" && (
          <>
            <Slider label="Pistil length 雌蕊长度" value={f.pistilLength} min={0.2} max={4} step={0.05} format={f2} onChange={(pistilLength) => set({ pistilLength })} />
            {(f.pistil === "lobed" || f.pistil === "split" || f.ovary === "lobed") && (
              <Slider label="Lobes 裂片" value={f.lobes} min={2} max={10} step={1} onChange={(lobes) => set({ lobes })} />
            )}
            <Slider label="Styles 花柱数" value={f.styles ?? 1} min={1} max={5} step={1} onChange={(styles) => set({ styles })} />
            <Slider label="Style twist 花柱扭转" value={f.styleTwist ?? 0} min={0} max={1} step={0.01} format={f2} onChange={(styleTwist) => set({ styleTwist })} />
          </>
        )}
      </div>
    </details>
  );
}
