// Lab panel (材质实验室): build one experiment out of two materials and a mask, try random combinations, keep the
// good ones, and send them to a flower part. Layout (docs/LAB_UI_RESEARCH.md, step 2):
//   sticky toolbar         Random / Swap / Reset (the quick loop, always visible)
//   Recipes 配方            starters (B&W print) + saved experiments
//   01 A · Base 底层       Color + Material (the same editors as a flower part)
//   02 B · Layer 叠加层     on/off + Color + Material of the second material
//   03 Mix 融合            where B shows (mask) and how it combines with A (blend)
//   sticky footer 使用      Save / Send to a part (undo) / Load from a part (asks first)
// View settings (spin, background, Mono effect) are on the 3D view itself (LabView.tsx).
// B, Mix and Recipes start closed so the page opens short.
import { useState, type ReactNode } from "react";
import { Choice, Slider, pct } from "../ui/controls";
import { ColorEditor, MaterialEditor } from "../ui/MaterialEditors";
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

/** Sticky toolbar at the top: the quick experiment loop (random, swap, reset) is always in reach. */
function Toolbar() {
  const randomize = useLab((s) => s.randomize);
  const swap = useLab((s) => s.swap);
  const reset = useLab((s) => s.reset);
  return (
    <div className="lab-toolbar">
      <div className="presets">
        <span className="ctl-label">Random 随机</span>
        <button type="button" className="ghost" onClick={() => randomize("all")}>🎲 All 全部</button>
        <button type="button" className="ghost" onClick={() => randomize("styles")}>Styles 风格</button>
        <button type="button" className="ghost" onClick={() => randomize("mask")}>Mask 遮罩</button>
      </div>
      <div className="presets">
        <button type="button" className="ghost" onClick={swap}>⇅ Swap A↔B 交换</button>
        <button type="button" className="ghost" onClick={reset}>Reset 重置</button>
      </div>
    </div>
  );
}

/** Recipes 配方: ready-made starters, then the experiments saved on this browser. */
function RecipesSection() {
  const recipes = useLab((s) => s.recipes);
  const load = useLab((s) => s.load);
  const remove = useLab((s) => s.remove);
  const monoPrint = useLab((s) => s.monoPrint);
  return (
    <>
      <div className="presets">
        <span className="ctl-label">Starters 起步</span>
        <button type="button" className="ghost" onClick={monoPrint}>B&W print 黑白图案</button>
      </div>
      {recipes.length > 0 ? (
        <ul className="recipes">
          {recipes.map((r, i) => (
            <li key={i}>
              <span>{r.name}</span>
              <span className="zh">{r.a.material.type} + {r.mix.material.type} · {r.mix.mask}</span>
              <button type="button" className="ghost" onClick={() => load(i)}>Load 读取</button>
              <button type="button" className="ghost" onClick={() => remove(i)}>✕</button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Nothing saved yet: use Save 保存 at the bottom.</p>
      )}
    </>
  );
}

/** Sticky footer 使用: save the experiment, send it to a flower part (undo), or start from a part (asks first). */
function UseFooter() {
  const lab = useLab();
  const [name, setName] = useState("");
  const [part, setPart] = useState<PartName>("petals");
  const fallback = `Experiment ${lab.recipes.length + 1}`;
  return (
    <div className="lab-footer">
      <div className="presets">
        <input className="text-input" placeholder={fallback} value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" className="ghost" onClick={() => { lab.save(name.trim() || fallback); setName(""); }}>Save 保存</button>
      </div>
      <div className="presets">
        <select className="text-input" value={part} onChange={(e) => setPart(e.target.value as PartName)} aria-label="Flower part 花的部件">
          {PART_NAMES.map((p) => <option key={p} value={p}>{PART_LABEL[p]}</option>)}
        </select>
        <button type="button" className="ghost" title="Color + Material + Mix → this part" onClick={() => lab.sendTo(part)}>Send 用到花上 →</button>
        <button
          type="button"
          className="ghost"
          title="Replace the experiment with this part's Color + Material + Mix"
          onClick={() => {
            if (window.confirm(`Replace the current experiment with ${PART_LABEL[part]}? 用这个部件替换当前实验？(Unsaved changes are lost 未保存的会丢失)`)) lab.loadFrom(part);
          }}
        >
          ← Load 读取
        </button>
      </div>
      {lab.lastSent && (
        <div className="presets">
          <span className="hint">Sent to {PART_LABEL[lab.lastSent.part]} 已发送 · see it in the Garden tab</span>
          <button type="button" className="ghost" onClick={lab.undoSend}>Undo 撤销</button>
        </div>
      )}
    </div>
  );
}

export default function LabPanel() {
  const bOn = useLab((s) => s.mix.on);
  const count = useLab((s) => s.recipes.length);
  return (
    <aside className="panel">
      <ModeTabs />
      <div className="panel-head">
        <h1>Material Lab</h1>
        <span className="zh">材质实验室</span>
      </div>
      <Toolbar />
      <Section num="☰" en="Recipes" zh="配方" note={count ? String(count) : undefined}>
        <RecipesSection />
      </Section>
      <Section num="01" en="A · Base" zh="底层" open>
        <LayerA />
      </Section>
      <Section num="02" en="B · Layer" zh="叠加层" note={bOn ? undefined : "off 已关闭"}>
        <LayerB />
      </Section>
      <Section num="03" en="Mix" zh="融合">
        <MixSection />
      </Section>
      <UseFooter />
    </aside>
  );
}
