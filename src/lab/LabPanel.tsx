// Lab panel (材质实验室): build one experiment out of two materials and a mask, try random combinations, keep the
// good ones, and send them to a flower part. Layout (docs/LAB_UI_RESEARCH.md, steps 2–3):
//   sticky toolbar         Random / Swap / Reset (the quick loop, always visible)
//   Recipes 配方            starters (B&W print) + saved experiments (closed)
//   Layers 图层             B over A, like a layer stack: a short summary each, B's eye = on/off. Click to edit.
//   editor                 ONE layer at a time. A: Color + Material. B: Mask + Blend first, then its Material.
//   ▶ Motion 动画           one motion for both layers (closed; its title says which), sent with the rest
//   sticky footer 使用      Save / Send to a part (undo) / Load from a part (asks first)
// View settings (spin, background, Mono effect) are on the 3D view itself (LabView.tsx).
import { useState, type ReactNode } from "react";
import { Choice, More, Slider, changed, pct } from "../ui/controls";
import { AnimationEditor, COLOR_BY, ColorEditor, MaterialEditor, MonoSliders } from "../ui/MaterialEditors";
import { GlitchFxEditor } from "../ui/GlitchFxEditor";
import { AuraEditor } from "../ui/AuraEditor";
import { captureLab, downloadLab } from "./capture";
import { PATTERNS, isSurfacePattern } from "../scene/patterns";
import { PART_NAMES, type ColorSpec, type MaskBy, type MaterialType, type PartName } from "../plant/spec";
import { STARTERS, useLab, type Recipe } from "./labStore";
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

/** B's editor: where it shows and how it blends first (that is what makes it a layer), then its own material. */
function LayerB() {
  const mix = useLab((s) => s.mix);
  const setB = useLab((s) => s.setB);
  const setMix = useLab((s) => s.setMix);
  return (
    <>
      {!mix.on && (
        <div className="presets">
          <span className="hint">B is off (eye in Layers): only A shows. Its settings are kept.</span>
          <button type="button" className="ghost" onClick={() => setMix({ on: true })}>Turn on 显示</button>
        </div>
      )}
      <span className="ctl-label group-title">Mask & Blend 遮罩与融合</span>
      <p className="hint">B is laid over A where the mask says. Cut = hard border; Mix = see-through; Add = B as light; Multiply = B tints A.</p>
      <MaskControls mix={mix} set={setMix} />
      <div className="subgroup">
        <span className="ctl-label group-title">Material 材质</span>
        <ColorEditor c={mix.color} set={(p) => setB("color", p)} style={mix.material.type} build="smooth" lab />
        <MaterialEditor m={mix.material} set={(p) => setB("material", p)} latest={() => useLab.getState().mix.material} halo={false} blade={leafLookOn(mix.material.leaf)} />
      </div>
    </>
  );
}

/** Mask + Blend of a Mix (Lab B and the Garden's Mix 融合). Core first; Map / Invert / Flow under More. */
export function MaskControls({ mix, set }: { mix: ReturnType<typeof useLab.getState>["mix"]; set: (p: Partial<typeof mix>) => void }) {
  const pattern = mix.mask !== "along" && mix.mask !== "up";
  const solid = pattern && !isSurfacePattern(mix.mask as Parameters<typeof isSurfacePattern>[0]);
  return (
    <>
      <PatternPicker label="Mask 遮罩 (where B shows)" value={mix.mask} onChange={(mask) => set({ mask })} extra={MASK_EXTRA} />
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
      <More id="mask" note={changed((mix.invert ? 1 : 0) + (solid && mix.maskMap === "surface" ? 1 : 0) + (pattern && mix.flow > 0 ? 1 : 0))}>
        {solid && (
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
        {pattern && <Slider label="Sharp 锐利" value={mix.maskSharp ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(maskSharp) => set({ maskSharp })} />}
        {pattern && <Slider label="Bleed 扎染渗边" value={mix.maskBleed ?? 0} min={0} max={1} step={0.01} format={pct} onChange={(maskBleed) => set({ maskBleed })} />}
      </More>
    </>
  );
}

const STYLE_NAME = (t: MaterialType) => (t === "ps1" ? "PS1" : t[0].toUpperCase() + t.slice(1));
const COLOR_NAME = (by: ColorSpec["by"]) => COLOR_BY.find((o) => o.value === by)?.label ?? by;
const MASK_NAME = (m: MaskBy) => MASK_EXTRA.find((o) => o.value === m)?.label ?? PATTERNS.find((p) => p.value === m)?.label ?? m;
const BLEND_NAME: Record<string, string> = { cut: "Cut 切分", mix: "Mix 渐变", add: "Add 叠光", multiply: "Multiply 正片叠底" };

/** Small strip of a layer's color ramp (none when it uses the specimen's own colors). */
function Swatch({ c }: { c: ColorSpec }) {
  return c.by === "part" ? <span className="layer-swatch own" title="Own colors 原色" /> : <span className="layer-swatch" style={{ background: `linear-gradient(90deg, ${c.ramp.join(", ")})` }} />;
}

/** Layers 图层: B drawn over A, top to bottom like a layer stack. Click a row to edit it; B's eye turns it on/off. */
function Layers({ sel, select }: { sel: "a" | "b"; select: (l: "a" | "b") => void }) {
  const a = useLab((s) => s.a);
  const mix = useLab((s) => s.mix);
  const setMix = useLab((s) => s.setMix);
  const row = (id: "a" | "b") => ({
    className: `layer-row${sel === id ? " on" : ""}${id === "b" && !mix.on ? " hidden" : ""}`,
    role: "button" as const,
    tabIndex: 0,
    "aria-pressed": sel === id,
    onClick: () => select(id),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(id); } },
  });
  return (
    <div className="layers">
      <span className="ctl-label">Layers 图层 <span className="dim">top = drawn last 上层盖住下层</span></span>
      <div {...row("b")}>
        <button
          type="button"
          className="layer-eye"
          aria-pressed={mix.on}
          title={mix.on ? "Hide B 关闭" : "Show B 显示"}
          onClick={(e) => { e.stopPropagation(); setMix({ on: !mix.on }); }}
        >
          {mix.on ? "👁" : "–"}
        </button>
        <span className="layer-name">B 叠加层</span>
        <Swatch c={mix.color} />
        <span className="layer-sub">{STYLE_NAME(mix.material.type)} · {MASK_NAME(mix.mask)} · {BLEND_NAME[mix.blend]}{mix.on ? "" : " · off 已关闭"}</span>
      </div>
      <div {...row("a")}>
        <span className="layer-eye" aria-hidden />
        <span className="layer-name">A 底层</span>
        <Swatch c={a.color} />
        <span className="layer-sub">{STYLE_NAME(a.material.type)} · {COLOR_NAME(a.color.by)}</span>
      </div>
    </div>
  );
}

/** Motion 动画 of the experiment (both layers move together), sent to the flower part with the rest. */
function MotionSection() {
  const anim = useLab((s) => s.animation);
  const setAnimation = useLab((s) => s.setAnimation);
  // A boolean, not an array: a new array each time would make zustand re-render forever.
  const hasPattern = true; // every style has its own Pattern motion now (drawn looks, Pearl, Natural Wear / Pattern…)
  return (
    <AnimationEditor
      a={anim}
      set={setAnimation}
      hasPattern={hasPattern}
      hint={anim.type === "pattern" ? "Pattern: Dream bands flow, Glitch blocks and grain jump." : "Moves both layers, like a flower part's Animation. Sent with Send 用到花上."}
    />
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
        <button type="button" className="ghost" title="New color palettes for A and B; nothing else changes" onClick={() => randomize("colors")}>Colors 颜色</button>
      </div>
      <div className="presets">
        <button type="button" className="ghost" onClick={swap}>⇅ Swap A↔B 交换</button>
        <button type="button" className="ghost" onClick={reset}>Reset 重置</button>
      </div>
    </div>
  );
}

/** A recipe's picture: its saved thumbnail, or (starters, older saves) A's and B's ramps side by side. */
function RecipeThumb({ r }: { r: Recipe }) {
  if (r.thumb) return <img className="recipe-thumb" src={r.thumb} alt="" />;
  const g = (c: ColorSpec) => `linear-gradient(180deg, ${c.ramp.join(", ")})`;
  return (
    <span className="recipe-thumb swatch">
      <span style={{ background: g(r.a.color) }} />
      <span style={{ background: g(r.mix.color) }} />
      <em>{STYLE_NAME(r.a.material.type)}{r.mix.on ? ` + ${STYLE_NAME(r.mix.material.type)}` : ""}</em>
    </span>
  );
}

/** Recipes 配方: built-in starters, then the experiments saved on this browser, as picture tiles. */
function RecipesSection() {
  const recipes = useLab((s) => s.recipes);
  const load = useLab((s) => s.load);
  const remove = useLab((s) => s.remove);
  const applyStarter = useLab((s) => s.applyStarter);
  const monoPrint = useLab((s) => s.monoPrint);
  return (
    <>
      <span className="ctl-label">Starters 起步</span>
      <div className="recipe-grid">
        {STARTERS.map((r, i) => (
          <button key={r.name} type="button" className="recipe-tile" title={r.name} onClick={() => applyStarter(i)}>
            <RecipeThumb r={r} />
            <span className="recipe-name">{r.name}</span>
          </button>
        ))}
        <button type="button" className="recipe-tile" title="Black-and-white print: also turns the View to Mono" onClick={monoPrint}>
          <span className="recipe-thumb bw" />
          <span className="recipe-name">B&W print 黑白图案</span>
        </button>
      </div>
      <span className="ctl-label">Saved 我的配方 <span className="dim">{recipes.length}</span></span>
      {recipes.length > 0 ? (
        <div className="recipe-grid">
          {recipes.map((r, i) => (
            <div key={i} className="recipe-cell">
              <button type="button" className="recipe-tile" title={`${r.name} · ${r.a.material.type} + ${r.mix.material.type} · ${r.mix.mask}`} onClick={() => load(i)}>
                <RecipeThumb r={r} />
                <span className="recipe-name">{r.name}</span>
              </button>
              <button type="button" className="recipe-remove" title="Delete 删除" onClick={() => remove(i)}>✕</button>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint">Nothing saved yet: use Save 保存 at the bottom. A picture of the tray is kept with it.</p>
      )}
    </>
  );
}

/** Sticky footer 使用: save the experiment, send it to a flower part (undo), or start from a part (asks first). */
/** Footer note for the last Send / random (labStore LastSent.what). */
function sentNote(what: string) {
  if (what === "all") return "Sent to all parts 已用到所有部位";
  if (what === "random") return "Every part got a random texture 所有部位已随机";
  if (what === "colors") return "Every part got new colors 所有部位已换颜色";
  const part = what.replace("one:", "") as PartName;
  return `Sent to ${PART_LABEL[part] ?? part} 已发送`;
}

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
        <button type="button" className="ghost" title="Color + Material + Mix + Motion → this part" onClick={() => lab.sendTo(part)}>Send 用到花上 →</button>
        <button
          type="button"
          className="ghost"
          title="Replace the experiment with this part's Color + Material + Mix + Motion"
          onClick={() => {
            if (window.confirm(`Replace the current experiment with ${PART_LABEL[part]}? 用这个部件替换当前实验？(Unsaved changes are lost 未保存的会丢失)`)) lab.loadFrom(part);
          }}
        >
          ← Load 读取
        </button>
      </div>
      <div className="presets">
        <button type="button" className="ghost" title="Color + Material + Mix + Motion → every part of the flower" onClick={lab.sendToAll}>Send to all parts 用到所有部位 →</button>
        <button type="button" className="ghost" title="Every part of the flower gets its own random texture (the experiment here is not changed)" onClick={lab.randomizeParts}>🎲 Random all parts 所有部位随机</button>
        <button type="button" className="ghost" title="Every part of the flower gets a new random color palette in one click; materials and the rest stay" onClick={lab.randomizePartColors}>🎨 Random colors 一键随机颜色</button>
      </div>
      {lab.lastSent && (
        <div className="presets">
          <span className="hint">{sentNote(lab.lastSent.what)} · see it in the flower preview</span>
          <button type="button" className="ghost" onClick={lab.undoSend}>Undo 撤销</button>
        </div>
      )}
    </div>
  );
}

/**
 * Screen effect 画面效果: a filter over the whole tray picture (Mono photo, or the Hydra-style Glitch). Not part of
 * a recipe or of Send; to keep a look, save it as a PNG or turn it into an image texture on layer A or B.
 */
function ScreenEffectSection() {
  const effect = useLab((s) => s.effect);
  const mono = useLab((s) => s.mono);
  const aura = useLab((s) => s.aura);
  const g = useLab((s) => s.glitchFx);
  const set = useLab((s) => s.set);
  const setA = useLab((s) => s.setA);
  const setB = useLab((s) => s.setB);
  const setMix = useLab((s) => s.setMix);
  const [msg, setMsg] = useState("");
  const takeAs = (layer: "a" | "b") => {
    const image = captureLab(128, "image/png");
    if (!image) return setMsg("Nothing drawn yet, try again 画面还没画好");
    const patch = { by: "image" as const, image, pixels: 128, mapping: "wrap" as const };
    if (layer === "a") setA("color", patch);
    else {
      setB("color", patch);
      setMix({ on: true });
    }
    set({ effect: "none" });
    setMsg(`Now the ${layer.toUpperCase()} color. Effect turned off so you see it; turn it on again any time.`);
  };
  return (
    <>
      <Choice
        label="Effect 效果"
        value={effect}
        onChange={(effect) => {
          set({ effect });
          setMsg("");
        }}
        options={[
          { value: "none", label: "None 无" },
          { value: "mono", label: "Mono 黑白照片" },
          { value: "glitch", label: "Glitch 故障画面" },
          { value: "aura", label: "Aura 光晕" },
        ]}
      />
      {effect === "mono" && <MonoSliders m={mono} set={(p) => set({ mono: { ...mono, ...p } })} />}
      {effect === "aura" && <AuraEditor a={aura} set={(p) => set({ aura: { ...aura, ...p } })} />}
      {effect === "glitch" && <GlitchFxEditor g={g} set={(p) => set({ glitchFx: { ...g, ...p } })} />}
      {effect !== "none" && (
        <>
          <div className="glitch-stage">Keep it 保存</div>
          <div className="glitch-row">
            <button type="button" className="ghost" onClick={() => downloadLab(effect)}>Save PNG 存为图片</button>
            <button type="button" className="ghost" onClick={() => takeAs("a")} title="The picture becomes layer A's Color (Image)">Use on A 用作 A</button>
            <button type="button" className="ghost" onClick={() => takeAs("b")} title="The picture becomes layer B's Color (Image)">Use on B 用作 B</button>
          </div>
          <p className="hint">Use on A / B: the tray picture becomes that layer's image color (Natural / Pearl show it), so it can go to a flower part with Send.</p>
        </>
      )}
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}

export default function LabPanel() {
  const count = useLab((s) => s.recipes.length);
  const [sel, setSel] = useState<"a" | "b">("a");
  const motion = useLab((s) => s.animation.type);
  const effect = useLab((s) => s.effect);
  const motionNote = motion === "none" ? undefined : { sway: "Sway 摇摆", pulse: "Pulse 呼吸", glitch: "Glitch 故障", pattern: "Pattern 图案流动" }[motion];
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
      <Layers sel={sel} select={setSel} />
      <section className="section layer-editor">
        <div className="layer-editor-head">
          {sel === "a" ? <>A · Base <span className="zh">底层</span></> : <>B · Layer <span className="zh">叠加层</span></>}
        </div>
        <div className="section-body">{sel === "a" ? <LayerA /> : <LayerB />}</div>
      </section>
      <Section num="▶" en="Motion" zh="动画" note={motionNote}>
        <MotionSection />
      </Section>
      <Section num="◧" en="Screen effect" zh="画面效果" note={effect === "none" ? undefined : effect === "mono" ? "Mono 黑白" : effect === "aura" ? "Aura 光晕" : "Glitch 故障"}>
        <ScreenEffectSection />
      </Section>
      <UseFooter />
    </aside>
  );
}
