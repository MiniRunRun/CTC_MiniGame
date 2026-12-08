// Lab panel (材质实验室): build one experiment out of two materials and a mask, try random combinations, keep the
// good ones, and send them to a flower part.
//   01 A · Base 底层       Color + Material (the same editors as a flower part)
//   02 B · Layer 叠加层     Color + Material of the second material
//   03 Mix 融合            where B shows (mask) and how it combines with A (blend)
//   04 Experiment 实验     random / swap / save / send to flower
// B and Mix start closed so the page opens short; A and Experiment start open.
import { useState, type ReactNode } from "react";
import { Choice, ColorPicker, Slider, pct } from "../ui/controls";
import { ColorEditor, MaterialEditor, MonoSliders } from "../ui/MaterialEditors";
import { isSurfacePattern } from "../scene/patterns";
import { PART_NAMES, type MaskBy, type PartName } from "../plant/spec";
import { useLab } from "./labStore";
import ModeTabs from "../ui/ModeTabs";
import { PatternPicker, TslControls } from "../ui/PatternPicker";
import { TSL } from "../scene/tslTextures";
import { leafLookOn } from "../scene/leafLook";

function Section(props: { num: string; en: string; zh: string; open?: boolean; note?: string; children: ReactNode }) {
  return (
    <details className="section" open={props.open}>
      <summary>
        <span className="num">{props.num}</span> {props.en} <span className="zh">{props.zh}</span>
        {props.note && <span className="zh"> · {props.note}</span>}
      </summary>
      <div className="section-body">{props.children}</div>
    </details>
  );
}

/** Mask choices besides the patterns (scene/patterns.ts). */
const MASK_EXTRA: { value: MaskBy; label: string }[] = [
  { value: "along", label: "Along 沿长度" },
  { value: "up", label: "Up 上下" },
];

const PART_LABEL: Record<PartName, string> = {
  stem: "Stem 茎",
  leaves: "Leaves 叶",
  petals: "Petals 花瓣",
  center: "Center 花心",
  sepals: "Sepals 萼片",
  fruit: "Fruit 果实",
};

function LayerA() {
  const a = useLab((s) => s.a);
  const setA = useLab((s) => s.setA);
  return (
    <>
      <ColorEditor c={a.color} set={(p) => setA("color", p)} style={a.material.type} build="smooth" lab />
      {/* Leaf look / Photo only when the material already has them (e.g. loaded from the leaves), so nothing is hidden. */}
      <MaterialEditor m={a.material} set={(p) => setA("material", p)} latest={() => useLab.getState().a.material} halo blade={leafLookOn(a.material.leaf)} />
    </>
  );
}

function LayerB() {
  const mix = useLab((s) => s.mix);
  const setB = useLab((s) => s.setB);
  const setMix = useLab((s) => s.setMix);
  return (
    <>
      {/* B can be off (B&W print turns it off): the switch is here so that state is never hidden. */}
      <Choice
        label="Layer B 叠加层"
        value={mix.on ? "on" : "off"}
        onChange={(v) => setMix({ on: v === "on" })}
        options={[
          { value: "on", label: "On 显示" },
          { value: "off", label: "Off 关闭" },
        ]}
      />
      {!mix.on && <p className="hint">B is off: only A shows. Its settings below are kept.</p>}
      <ColorEditor c={mix.color} set={(p) => setB("color", p)} style={mix.material.type} build="smooth" lab />
      <MaterialEditor m={mix.material} set={(p) => setB("material", p)} latest={() => useLab.getState().mix.material} halo={false} blade={leafLookOn(mix.material.leaf)} />
    </>
  );
}

export function MaskControls({ mix, set }: { mix: ReturnType<typeof useLab.getState>["mix"]; set: (p: Partial<typeof mix>) => void }) {
  const pattern = mix.mask !== "along" && mix.mask !== "up";
  return (
    <>
      <PatternPicker label="Mask 遮罩 (where B shows)" value={mix.mask} onChange={(mask) => set({ mask })} extra={MASK_EXTRA} />
      {pattern && !isSurfacePattern(mix.mask as Parameters<typeof isSurfacePattern>[0]) && (
        <Choice
          label="Map 贴法"
          value={mix.maskMap ?? "solid"}
          onChange={(maskMap) => set({ maskMap })}
          options={[
            { value: "solid", label: "Solid 3D 实体" },
            { value: "surface", label: "Surface 沿表面" },
          ]}
        />
      )}
      {pattern && !TSL[mix.mask] && <Slider label="Scale 密度" value={mix.scale} min={1} max={40} step={0.5} format={(v) => v.toFixed(1)} onChange={(scale) => set({ scale })} />}
      {TSL[mix.mask] && <TslControls type={mix.mask} params={mix.maskParams} setParams={(maskParams) => set({ maskParams })} noColors />}
      <Slider label="Balance A↔B 比例" value={mix.balance} min={0} max={1} step={0.01} format={pct} onChange={(balance) => set({ balance })} />
      <Choice
        label="Blend 融合方式"
        value={mix.blend}
        onChange={(blend) => set({ blend })}
        options={[
          { value: "cut", label: "Cut 切分" },
          { value: "mix", label: "Mix 渐变" },
          { value: "add", label: "Add 叠光" },
          { value: "multiply", label: "Multiply 正片叠底" },
        ]}
      />
      {mix.blend !== "cut" && (
        <Slider label="Softness 柔和" value={mix.softness} min={0} max={1} step={0.01} format={pct} onChange={(softness) => set({ softness })} />
      )}
      <Choice
        label="Invert 反转"
        value={mix.invert ? "on" : "off"}
        onChange={(v) => set({ invert: v === "on" })}
        options={[
          { value: "off", label: "A outside 正常" },
          { value: "on", label: "Swap areas 反转" },
        ]}
      />
      {pattern && <Slider label="Flow 流动" value={mix.flow} min={0} max={1} step={0.01} format={pct} onChange={(flow) => set({ flow })} />}
    </>
  );
}

function MixSection() {
  const mix = useLab((s) => s.mix);
  const setMix = useLab((s) => s.setMix);
  return (
    <>
      {!mix.on && <p className="hint">Layer B is off (02 B · Layer): the mask has no effect.</p>}
      <p className="hint">B is laid over A where the mask says. Cut = hard border; Mix = see-through; Add = B as light; Multiply = B tints A.</p>
      <MaskControls mix={mix} set={setMix} />
    </>
  );
}

function ExperimentSection() {
  const lab = useLab();
  const [name, setName] = useState("");
  const [sent, setSent] = useState("");
  return (
    <>
      <div className="presets">
        <span className="ctl-label">Random 随机</span>
        <button type="button" className="ghost" onClick={() => lab.randomize("all")}>Everything 全部</button>
        <button type="button" className="ghost" onClick={() => lab.randomize("styles")}>Styles 风格</button>
        <button type="button" className="ghost" onClick={() => lab.randomize("mask")}>Mask 遮罩</button>
      </div>
      <div className="presets">
        <span className="ctl-label">Edit 编辑</span>
        <button type="button" className="ghost" onClick={lab.swap}>Swap A↔B 交换</button>
        <button type="button" className="ghost" onClick={lab.reset}>Reset 重置</button>
        <button type="button" className="ghost" onClick={() => lab.set({ spin: !lab.spin })}>{lab.spin ? "Stop 停转" : "Spin 旋转"}</button>
      </div>
      <ColorPicker label="Background 背景" value={lab.background} onChange={(background) => lab.set({ background })} />
      <Choice
        label="Effect 后期效果"
        value={lab.effect}
        onChange={(effect) => lab.set({ effect })}
        options={[
          { value: "none", label: "None 无" },
          { value: "mono", label: "Mono 黑白照片" },
        ]}
      />
      <div className="presets">
        <span className="ctl-label">Black & white 黑白图案</span>
        <button type="button" className="ghost" onClick={lab.monoPrint}>Apply B&W print 一键黑白图案</button>
      </div>
      {lab.effect === "mono" && (
        <>
          <p className="hint">Black-and-white photo: whites glow into the dark around them, slight softness, film grain.</p>
          <MonoSliders m={lab.mono} set={(p) => lab.set({ mono: { ...lab.mono, ...p } })} />
        </>
      )}

      <div className="presets">
        <span className="ctl-label">Save 收藏</span>
        <input className="text-input" placeholder={`Experiment ${lab.recipes.length + 1}`} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="ghost" onClick={() => { lab.save(name.trim() || `Experiment ${lab.recipes.length + 1}`); setName(""); }}>Save 保存</button>
      </div>
      {lab.recipes.length > 0 && (
        <ul className="recipes">
          {lab.recipes.map((r, i) => (
            <li key={i}>
              <span>{r.name}</span>
              <span className="zh">{r.a.material.type} + {r.mix.material.type} · {r.mix.mask}</span>
              <button type="button" className="ghost" onClick={() => lab.load(i)}>Load 读取</button>
              <button type="button" className="ghost" onClick={() => lab.remove(i)}>✕</button>
            </li>
          ))}
        </ul>
      )}

      <div className="presets">
        <span className="ctl-label">Send to flower 用到花上 (Color + Material + Mix)</span>
        {PART_NAMES.map((p) => (
          <button key={p} type="button" className="ghost" onClick={() => { lab.sendTo(p); setSent(PART_LABEL[p]); }}>{PART_LABEL[p]}</button>
        ))}
      </div>
      {sent && <p className="hint">Sent to {sent}. Open the Garden tab to see it on the flower.</p>}
      <div className="presets">
        <span className="ctl-label">Load from flower 从花上读取</span>
        {PART_NAMES.map((p) => (
          <button key={p} type="button" className="ghost" onClick={() => lab.loadFrom(p)}>{PART_LABEL[p]}</button>
        ))}
      </div>
    </>
  );
}

export default function LabPanel() {
  const bOn = useLab((s) => s.mix.on);
  return (
    <aside className="panel">
      <ModeTabs />
      <div className="panel-head">
        <h1>Material Lab</h1>
        <span className="zh">材质实验室</span>
      </div>
      <Section num="01" en="A · Base" zh="底层" open>
        <LayerA />
      </Section>
      <Section num="02" en="B · Layer" zh="叠加层" note={bOn ? undefined : "off 已关闭"}>
        <LayerB />
      </Section>
      <Section num="03" en="Mix" zh="融合">
        <MixSection />
      </Section>
      <Section num="04" en="Experiment" zh="实验" open>
        <ExperimentSection />
      </Section>
    </aside>
  );
}
