// Construct 造花 (player site, docs/GARDEN_UX.md §8): the row of the player's flowers, and the editor for one flower.
//   Row:    three flowers (previous · current · next), ◀ ▶, "+ 新花" from a family template, timeline = the middle
//           flower's life (sowing → death), "去种花 →" to the Botanical Garden.
//   Editor: hover a part → it glows, click → selected (PartPickContext in scene/Plant.tsx). Left Form 形态, right
//           Styling 风格 (Lab recipes + the part's color / material editors). Name on top, Save at the bottom,
//           timeline = this flower's life.
// The editor edits the builder store (usePlant): the flower is loaded into it and saved back (playStore).
import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import Plant, { PartPickContext, PlantView, type PartPick } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { CLASSES } from "../plant/taxonomy";
import { cycleDays, timingOf } from "../plant/growth";
import { randomizeInFamily } from "../plant/randomize";
import { usePlant } from "../state/store";
import { ArchitectureControls, PART_SECTIONS, PartForm, PartStyle } from "../ui/Panel";
import { STARTERS, useLab, type Recipe } from "../lab/labStore";
import { usePlay } from "./playStore";
import { Tip } from "./Tip";

/** The plant on `day` of its life, or finished (null). */
function grownTo(spec: PlantSpec, day: number | null): PlantSpec {
  return day === null ? spec : { ...spec, growth: { ...spec.growth, on: true, day } };
}
const lifeOf = (spec: PlantSpec) => cycleDays(timingOf(spec.growth, shapesOf(spec)).timing);

/** Bottom timeline: drag through one plant's life; "成株" = the finished plant. */
export function LifeTimeline({ life, day, onDay }: { life: number; day: number | null; onDay: (d: number | null) => void }) {
  const marks = 12;
  return (
    <div className="pl-timeline">
      <button type="button" className={day === null ? "pl-chip on" : "pl-chip"} onClick={() => onDay(null)}>成株 Full</button>
      <div className="pl-track">
        {Array.from({ length: marks + 1 }, (_, i) => <span key={i} className="pl-tick" style={{ left: `${(i / marks) * 100}%` }} />)}
        <input type="range" min={0} max={Math.ceil(life)} step={0.5} value={day ?? Math.ceil(life * 0.45)} onChange={(e) => onDay(Number(e.target.value))} />
      </div>
      <span className="pl-day">{day === null ? "拖动看它的一生" : `第 ${Math.round(day)} 天 / ${Math.round(life)}`}</span>
    </div>
  );
}

function StudioLights() {
  return <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />;
}

// ─── Row ────────────────────────────────────────────────────────────────────────────────────────────────────

export function ConstructRow() {
  const flowers = usePlay((s) => s.flowers);
  const current = usePlay((s) => s.current);
  const { setCurrent, edit, newFlower, go, removeFlower } = usePlay.getState();
  const [day, setDay] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const mid = flowers[current];
  const life = useMemo(() => (mid ? lifeOf(mid.spec) : 100), [mid]);
  const slots: { f: (typeof flowers)[number]; x: number; i: number }[] = [];
  for (const [off, x] of [[-1, -1.25], [0, 0], [1, 1.25]] as const) {
    const i = current + off;
    if (flowers[i]) slots.push({ f: flowers[i], x, i });
  }
  return (
    <div className="pl-screen">
      <div className="pl-top">
        <span className="pl-pill on">Construct 造花</span>
        <span className="pl-title">{mid ? mid.name : "还没有花"}</span>
        <button type="button" className="pl-pill go" disabled={!flowers.length} onClick={() => go("garden")}>去种花 → Garden</button>
      </div>
      <div className="pl-stage">
        <Canvas camera={{ position: [0, 0.75, 3.4], fov: 38 }} shadows dpr={[1, 2]}>
          <color attach="background" args={["#ffffff"]} />
          <StudioLights />
          {slots.map(({ f, x, i }) => (
            <group key={f.id} position={[x, 0, 0]} scale={i === current ? 1 : 0.7} onClick={(e) => { e.stopPropagation(); i === current ? edit(f.id) : setCurrent(i); }}>
              <PlantView spec={i === current ? grownTo(f.spec, day) : f.spec} />
            </group>
          ))}
          <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={6} blur={2.5} far={2} />
          <OrbitControls makeDefault target={[0, 0.45, 0]} enablePan={false} enableZoom={false} minPolarAngle={1.1} maxPolarAngle={1.55} />
        </Canvas>
        <button type="button" className="pl-arrow left" disabled={current <= 0} onClick={() => setCurrent(current - 1)}>◀</button>
        <button type="button" className="pl-arrow right" disabled={current >= flowers.length - 1} onClick={() => setCurrent(current + 1)}>▶</button>
        <div className="pl-row-actions">
          {mid && <button type="button" className="pl-pill" onClick={() => edit(mid.id)}>✎ 编辑 {mid.name}</button>}
          <button type="button" className="pl-pill" onClick={() => setPicking(!picking)}>＋ 新花</button>
          {mid && <button type="button" className="pl-pill quiet" onClick={() => window.confirm(`删除 ${mid.name}？`) && removeFlower(mid.id)}>删除</button>}
          <span className="pl-count">{flowers.length ? `${current + 1} / ${flowers.length}` : ""}</span>
        </div>
        {picking && (
          <div className="pl-float pl-templates">
            <b>选一个物种模板 Pick a species</b>
            <div className="pl-chips">
              {CLASSES.map((c, i) => (
                <button key={c.id} type="button" className="pl-chip" title={c.example} onClick={() => { setPicking(false); newFlower(i); }}>{c.zh}</button>
              ))}
            </div>
          </div>
        )}
        <Tip id="construct" text="这里是你的花。点中间那棵开始编辑，或者 ＋ 新花。做好了点右上「去种花」。" />
      </div>
      {mid && <LifeTimeline life={life} day={day} onDay={setDay} />}
    </div>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────────────────────────────────────

type Pick = PartName | "whole";
const PART_TABS: { value: Pick; label: string }[] = [
  { value: "whole", label: "整株" },
  ...PART_SECTIONS.map((s) => ({ value: s.part, label: s.zh })),
];

/** A recipe as a picture tile: the saved thumbnail, or the A color ramp for starters (shared with the garden). */
export function RecipeTile({ r, onClick }: { r: Recipe; onClick: () => void }) {
  return (
    <button type="button" className="pl-recipe" onClick={onClick} title={r.name}>
      {r.thumb ? <img src={r.thumb} alt="" /> : <i style={{ background: `linear-gradient(135deg, ${r.a.color.ramp.join(",")})` }} />}
      <span>{r.name.replace(/^In · /, "")}</span>
    </button>
  );
}

/** A Lab recipe → one part (or every part): color, material, mix, motion (like the Lab's Send). */
function applyRecipe(r: Recipe, target: Pick) {
  const parts = target === "whole" ? PART_SECTIONS.map((s) => s.part) : [target];
  const setPart = usePlant.getState().setPart;
  for (const part of parts) {
    setPart(part, "color", r.a.color);
    setPart(part, "material", r.a.material);
    setPart(part, "mix", r.mix);
    if (r.animation) setPart(part, "animation", r.animation);
  }
}

function RecipeChips({ target }: { target: Pick }) {
  const saved = useLab((s) => s.recipes);
  const all = [...STARTERS, ...saved];
  return (
    <div className="pl-group">
      <h3>材质配方 Recipes <em>→ {target === "whole" ? "整株" : PART_TABS.find((t) => t.value === target)?.label}</em></h3>
      <div className="pl-recipes">
        {all.map((r, i) => <RecipeTile key={i} r={r} onClick={() => applyRecipe(r, target)} />)}
      </div>
    </div>
  );
}

export function FlowerEditor() {
  const editing = usePlay((s) => s.flowers.find((f) => f.id === s.editing));
  const [name, setName] = useState(editing?.name ?? "");
  const [hover, setHover] = useState<PartName | null>(null);
  const [sel, setSel] = useState<Pick>("whole");
  const spec = usePlant((s) => s.spec);
  const life = useMemo(() => lifeOf(spec), [spec.growth.auto, spec.growth.timing, spec.architecture, spec.parts]);
  const day = spec.growth.on ? spec.growth.day : null;
  const setDay = (d: number | null) => usePlant.getState().update("growth", d === null ? { on: false } : { on: true, day: d, underground: false });
  const pick: PartPick = { hover, selected: sel === "whole" ? null : sel, onHover: setHover, onPick: setSel };
  const back = () => {
    if (window.confirm("不保存，回到造花？ Leave without saving?")) usePlay.setState({ editing: null, screen: "construct" });
  };
  const height = spec.parts.stem.shape.length;
  return (
    <div className="pl-screen">
      <div className="pl-top">
        <button type="button" className="pl-pill" onClick={back}>← Construct</button>
        <input className="pl-name" value={name} placeholder="Name your plant 给它起个名字" onChange={(e) => setName(e.target.value)} />
        <button type="button" className="pl-pill" onClick={() => usePlant.setState((st) => ({ spec: randomizeInFamily(st.spec) }))}>🎲 随机</button>
      </div>
      <div className="pl-stage">
        <Canvas camera={{ position: [0.9, height * 0.8 + 0.4, 1.7], fov: 40 }} shadows dpr={[1, 2]} onPointerMissed={() => setSel("whole")}>
          <color attach="background" args={["#ffffff"]} />
          <StudioLights />
          <PartPickContext.Provider value={pick}>
            <Plant />
          </PartPickContext.Provider>
          <ContactShadows position={[0, 0, 0]} opacity={0.35} scale={3} blur={2.5} far={2} />
          <OrbitControls makeDefault target={[0, height * 0.6, 0]} enablePan={false} minDistance={0.25} maxDistance={5} />
        </Canvas>
        <aside className="pl-side left">
          <span className="pl-pill on">Form 形态</span>
          <h3>部件 Part</h3>
          <div className="pl-chips tabs">
            {PART_TABS.map((t) => (
              <button key={t.value} type="button" className={sel === t.value ? "pl-chip on" : "pl-chip"} onClick={() => setSel(t.value)} onMouseEnter={() => t.value !== "whole" && setHover(t.value)} onMouseLeave={() => setHover(null)}>
                {t.label}
              </button>
            ))}
          </div>
          <h3>{sel === "whole" ? "整株结构 Structure" : `${PART_TABS.find((t) => t.value === sel)?.label} 的形状 Shape`}</h3>
          <div className="pl-editor">{sel === "whole" ? <ArchitectureControls /> : <PartForm part={sel} />}</div>
        </aside>
        <aside className="pl-side right">
          <span className="pl-pill on">Styling 风格</span>
          <RecipeChips target={sel} />
          <h3>{sel === "whole" ? "细调 Fine-tune" : `${PART_TABS.find((t) => t.value === sel)?.label} 的颜色与材质`}</h3>
          <div className="pl-editor">{sel === "whole" ? <p className="hint">选一个部件（在花上点，或左边的标签）来细调颜色和材质。</p> : <PartStyle part={sel} />}</div>
        </aside>
        <button type="button" className="pl-pill save" onClick={() => usePlay.getState().saveEditing(name)}>Save the plant 保存</button>
        <Tip id="edit" text="鼠标悬停在花上，部件会发光；点一下选中它。左边改形状，右边改颜色和材质。起个名字，然后保存。" />
      </div>
      <LifeTimeline life={life} day={day} onDay={setDay} />
    </div>
  );
}
