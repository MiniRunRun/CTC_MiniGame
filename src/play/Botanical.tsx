// Botanical Garden 植物园 (player site, owner's sketch, docs/GARDEN_UX.md §8): the Digital Garden's world and store
// (src/garden/) with the player's layout on top:
//   top:    date · BOTANICAL GARDEN · time (real date and local time; the sun follows the real clock)
//   corners: XYZ view gizmo (top left, in the 3D view) · Global Control 天气 (top right: sun / irrigation / wind)
//   left:   Plant 种植 (the player's flowers → sow brush) · Select 选择 (pick a plant → inspector) · Clean 擦除 (erase brush)
//   right:  Species 物种 (edit a planted species: every plant of it updates; overwrite the flower or save as new) ·
//           Scene 场景 · Light 光影 · Filter 滤镜 (skeleton: Light works, Scene / Filter are placeholders)
//   bottom: timeline = garden days. Growth runs in real time; drag to skip ahead (or back).
import { useEffect, useMemo, useState } from "react";
import { GizmoHelper, GizmoViewport } from "@react-three/drei";
import GardenView from "../garden/GardenView";
import { isAlive, kindInfo, needsInfo, useGarden, type BrushMode } from "../garden/gardenStore";
import { CLASS_BY_ID } from "../plant/taxonomy";
import { Choice, ColorPicker, Slider, pct } from "../ui/controls";
import type { MaterialType, PartName, PlantSpec } from "../plant/spec";
import { STARTERS } from "../lab/labStore";
import { RecipeTile } from "./Construct";
import { startGardenSave } from "./gardenSave";
import { usePlay } from "./playStore";
import { Tip } from "./Tip";

const REAL_SPEED = 1 / 86_400; // garden days per second = real time

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const two = (n: number) => String(n).padStart(2, "0");
  return (
    <div className="pl-header">
      <span>{two(now.getDate())}.{two(now.getMonth() + 1)}.{now.getFullYear()}</span>
      <b>BOTANICAL<br />GARDEN</b>
      <span>{two(now.getHours())}:{two(now.getMinutes())}</span>
    </div>
  );
}

/** Global Control 天气: a round button; open = sun / irrigation / wind for the whole garden. */
function Weather() {
  const [open, setOpen] = useState(false);
  const env = useGarden((s) => s.env);
  const setEnv = useGarden((s) => s.setEnv);
  return (
    <div className="pl-weather">
      <button type="button" className={open ? "pl-dial on" : "pl-dial"} onClick={() => setOpen(!open)} title="Global Control 全局环境：阳光 / 灌溉 / 风">
        <svg viewBox="0 0 100 100">
          {/* One ring per setting, filled by its value: sun outside, irrigation, wind inside. */}
          {([["sun", 40, "#f2b705"], ["water", 31, "#3b8ee8"], ["wind", 22, "#7cc4a4"]] as const).map(([k, r, c]) => {
            const len = 2 * Math.PI * r;
            return (
              <g key={k}>
                <circle cx="50" cy="50" r={r} fill="none" stroke="#dedede" strokeWidth="5" />
                <circle cx="50" cy="50" r={r} fill="none" stroke={c} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(len * env[k]) / 100} ${len}`} transform="rotate(-90 50 50)" />
              </g>
            );
          })}
        </svg>
        <span className="pl-dial-label">Global</span>
      </button>
      {open && (
        <div className="pl-float pl-editor">
          <Slider label="☀ Sun 阳光" value={env.sun} min={0} max={100} step={1} onChange={(sun) => setEnv({ sun })} />
          <Slider label="💧 Irrigation 灌溉" value={env.water} min={0} max={100} step={1} onChange={(water) => setEnv({ water })} />
          <Slider label="🌬 Wind 风" value={env.wind} min={0} max={100} step={1} onChange={(wind) => setEnv({ wind })} />
          <p className="hint">每个物种需要的不一样：越不合适，活得越短。</p>
        </div>
      )}
    </div>
  );
}

type Tool = "plant" | "select" | "clean";
const TOOL_BRUSH: Record<Tool, BrushMode> = { plant: "sow", select: "select", clean: "erase" };

function PlantPanel() {
  const flowers = usePlay((s) => s.flowers);
  const seedId = useGarden((s) => s.seedId);
  const brush = useGarden((s) => s.brush);
  const setBrush = useGarden((s) => s.setBrush);
  return (
    <div className="pl-float pl-tool-panel pl-editor">
      <h2>Plant 种植</h2>
      <h3>你的花 Your plants</h3>
      <div className="pl-chips">
        {flowers.map((f) => (
          <span key={f.id} className={seedId === f.id ? "pl-chip on" : "pl-chip"}>
            <button type="button" onClick={() => useGarden.getState().setSeed(f.spec, f.name, f.id)}>
              <i style={{ background: f.spec.parts.petals.shape.color }} />{f.name}
            </button>
            <button type="button" title="回去编辑" onClick={() => usePlay.getState().edit(f.id)}>✎</button>
          </span>
        ))}
      </div>
      {!seedId && <p className="hint">先选一棵花，再在地上拖动播种。</p>}
      <Slider label="Brush 范围" value={brush.radius} min={0.15} max={2} step={0.05} onChange={(radius) => setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <Slider label="Seeds 每笔" value={brush.density} min={1} max={10} step={1} onChange={(density) => setBrush({ density })} />
      <button type="button" className="pl-pill" onClick={() => usePlay.getState().go("construct")}>＋ 去造新花</button>
    </div>
  );
}

function CleanPanel() {
  const brush = useGarden((s) => s.brush);
  const setBrush = useGarden((s) => s.setBrush);
  return (
    <div className="pl-float pl-tool-panel pl-editor">
      <h2>Clean 擦除</h2>
      <Slider label="Brush 范围" value={brush.radius} min={0.15} max={2} step={0.05} onChange={(radius) => setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <p className="hint">在地上拖动，擦掉植物。</p>
    </div>
  );
}

/** Select 选择: the picked plant — its species, family, age, life here, why it suffers; delete. */
function Inspector() {
  const id = useGarden((s) => s.selected);
  const p = useGarden((s) => s.plants.find((x) => x.id === s.selected));
  const kind = useGarden((s) => (p ? s.kinds[p.kind] : undefined));
  const meta = useGarden((s) => (p ? s.kindMeta[p.kind] : undefined));
  const env = useGarden((s) => s.env);
  const day = useGarden((s) => s.day);
  if (id === null || !p || !kind) return <div className="pl-float pl-tool-panel"><p className="hint">点一棵植物，看它的情况。</p></div>;
  const info = kindInfo(kind, env);
  const fam = CLASS_BY_ID[needsInfo(kind).classId];
  return (
    <div className="pl-float pl-tool-panel pl-editor">
      <h2>{meta?.name ?? "植物"}</h2>
      <p className="hint">{fam.zh} · 第 {Math.floor(day - p.sowDay)} 天 · 寿命 {Math.round(info.cycle)} 天（{Math.round(info.fit.life * 100)}%）</p>
      <p className="hint">{info.fit.notes.length ? info.fit.notes.join(" · ") : "这里很适合它 thriving"}</p>
      <div className="pl-chips">
        <button type="button" className="pl-chip" onClick={() => useGarden.getState().removePlant(p.id)}>删除这棵</button>
        <button type="button" className="pl-chip" onClick={() => useGarden.getState().select(null)}>✕</button>
      </div>
    </div>
  );
}

const STYLES: { value: MaterialType; label: string }[] = [
  { value: "natural", label: "自然" },
  { value: "pearl", label: "珍珠" },
  { value: "dream", label: "梦境" },
  { value: "frost", label: "磨砂" },
  { value: "glitch", label: "故障" },
  { value: "toon", label: "木刻" },
];
const PARTS: PartName[] = ["stem", "leaves", "petals", "center", "sepals", "fruit"];

/** Species 物种: pick a planted species and change it; every plant of it updates. Then keep it in Construct:
 * overwrite the flower it came from, or save it as a new flower (owner, 2026-12-08). */
function SpeciesPanel() {
  const kinds = useGarden((s) => s.kinds);
  const meta = useGarden((s) => s.kindMeta);
  const counts = useGarden((s) => {
    const c: Record<string, number> = {};
    for (const p of s.plants) if (isAlive(s, p, s.day)) c[p.kind] = (c[p.kind] ?? 0) + 1;
    return JSON.stringify(c);
  });
  const n: Record<string, number> = JSON.parse(counts);
  const planted = Object.keys(n);
  const [k, setK] = useState<string | null>(null);
  const kind = k ? kinds[k] : undefined;
  const edit = (fn: (s: PlantSpec) => PlantSpec) => k && useGarden.getState().editKind(k, fn);
  const shape = (part: "petals" | "leaves", color: string) => edit((s) => ({ ...s, parts: { ...s.parts, [part]: { ...s.parts[part], shape: { ...s.parts[part].shape, color } } } }));
  const allParts = (fn: (p: PlantSpec["parts"][PartName]) => PlantSpec["parts"][PartName]) =>
    edit((s) => ({ ...s, parts: Object.fromEntries(PARTS.map((part) => [part, fn(s.parts[part])])) as PlantSpec["parts"] }));
  const style = kind?.parts.petals.material.type ?? "natural";
  const m = k ? meta[k] : undefined;
  const keep = (mode: "overwrite" | "new") => {
    if (!k || !kind) return;
    const play = usePlay.getState();
    if (mode === "overwrite" && m?.flowerId && play.flowers.some((f) => f.id === m.flowerId)) play.updateFlower(m.flowerId, kind);
    else {
      const name = window.prompt("新花的名字 Name", `${m?.name ?? "花"} 2`);
      if (!name) return;
      const id = play.addFlower(name, kind);
      useGarden.getState().setKindMeta(k, { name, flowerId: id });
    }
  };
  return (
    <div className="pl-editor">
      <h2>Species 物种</h2>
      {!planted.length && <p className="hint">花园里还没有植物。</p>}
      <div className="pl-chips">
        {planted.map((id) => (
          <button key={id} type="button" className={k === id ? "pl-chip on" : "pl-chip"} onClick={() => setK(id)}>
            {meta[id]?.name ?? id} × {n[id]}
          </button>
        ))}
      </div>
      {kind && (
        <>
          <ColorPicker label="Petal color 花色" value={kind.parts.petals.shape.color} onChange={(c) => shape("petals", c)} />
          <ColorPicker label="Leaf color 叶色" value={kind.parts.leaves.shape.color} onChange={(c) => shape("leaves", c)} />
          <Choice label="Style 风格（整株）" value={style} options={STYLES} onChange={(type) => allParts((p) => ({ ...p, material: { ...p.material, type } }))} />
          <h3>Materials 材质配方</h3>
          <div className="pl-recipes">
            {STARTERS.slice(0, 12).map((r, i) => (
              <RecipeTile key={i} r={r} onClick={() => allParts((p) => ({ ...p, color: r.a.color, material: r.a.material, mix: r.mix }))} />
            ))}
          </div>
          <p className="hint">花园里所有「{m?.name}」都会一起变。要留下这个改动：</p>
          <div className="pl-chips">
            {m?.flowerId && <button type="button" className="pl-chip" onClick={() => keep("overwrite")}>覆盖原来的花</button>}
            <button type="button" className="pl-chip" onClick={() => keep("new")}>存为新的花</button>
          </div>
        </>
      )}
    </div>
  );
}

function LightPanel() {
  const light = useGarden((s) => s.light);
  const setLight = useGarden((s) => s.setLight);
  return (
    <div className="pl-editor">
      <h2>Light 光影</h2>
      <Choice label="Light" value={light.mode} onChange={(mode) => setLight({ mode })} options={[{ value: "soft", label: "Soft 柔光" }, { value: "cinema", label: "Cinema 电影光" }]} />
      <Slider label="Environment 环境光" value={light.env} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(env) => setLight({ env })} />
      {light.mode === "cinema" && <Slider label="Darkness 暗部" value={light.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => setLight({ dark })} />}
      <p className="hint">太阳的位置跟着真实时间走；晚上花园会变暗。</p>
    </div>
  );
}

type Side = "species" | "scene" | "light" | "filter";

/** Bottom timeline: the garden's days. Real time keeps it moving; drag to skip ahead or go back. */
function GardenTimeline() {
  const day = useGarden((s) => s.day);
  const end = useGarden((s) => Math.max(120, Math.ceil((s.day * 1.5) / 30) * 30));
  const { setDay, setPlaying } = useGarden.getState();
  return (
    <div className="pl-timeline">
      <span className="pl-chip on">第 {Math.floor(day)} 天</span>
      <div className="pl-track">
        {Array.from({ length: 13 }, (_, i) => <span key={i} className="pl-tick" style={{ left: `${(i / 12) * 100}%` }} />)}
        <input type="range" min={0} max={end} step={0.25} value={day} onChange={(e) => setDay(Number(e.target.value))} onPointerUp={() => setPlaying(true)} onKeyUp={() => setPlaying(true)} />
      </div>
      <span className="pl-day">拖动跳过生长 · 0 – {end} 天</span>
    </div>
  );
}

export function Botanical() {
  const [tool, setTool] = useState<Tool>("plant");
  const [side, setSide] = useState<Side | null>(null);
  // Real-time growth while this screen is open; the Digital Garden's own speed comes back on leaving.
  useEffect(() => {
    startGardenSave();
    const g = useGarden.getState();
    const before = g.speed;
    g.setSpeed(REAL_SPEED);
    g.setPlaying(true);
    return () => useGarden.getState().setSpeed(before);
  }, []);
  useEffect(() => {
    useGarden.getState().setBrush({ mode: TOOL_BRUSH[tool] });
    if (tool !== "select") useGarden.getState().select(null);
  }, [tool]);
  const sides = useMemo(() => [
    { id: "species" as const, label: "Species" },
    { id: "scene" as const, label: "Scene" },
    { id: "light" as const, label: "Light" },
    { id: "filter" as const, label: "Filter" },
  ], []);
  return (
    <div className="pl-screen garden">
      <div className="pl-stage">
        <GardenView realSun>
          <GizmoHelper alignment="top-left" margin={[64, 64]}>
            <GizmoViewport axisColors={["#e5487a", "#5fd35f", "#4a6cf0"]} labelColor="#111" />
          </GizmoHelper>
        </GardenView>
        <Clock />
        <Weather />
        <nav className="pl-tools">
          {(["plant", "select", "clean"] as const).map((t) => (
            <button key={t} type="button" className={tool === t ? "on" : ""} onClick={() => setTool(t)}>
              {{ plant: "Plant", select: "Select", clean: "Clean" }[t]}
            </button>
          ))}
        </nav>
        {tool === "plant" && <PlantPanel />}
        {tool === "select" && <Inspector />}
        {tool === "clean" && <CleanPanel />}
        <nav className="pl-tools right">
          {sides.map((s) => (
            <button key={s.id} type="button" className={side === s.id ? "on" : ""} onClick={() => setSide(side === s.id ? null : s.id)}>{s.label}</button>
          ))}
        </nav>
        {side && (
          <div className="pl-float pl-side-panel">
            {side === "species" && <SpeciesPanel />}
            {side === "light" && <LightPanel />}
            {side === "scene" && <p className="hint">Scene 场景：白色世界。以后加：土地草地、黑色世界、背景颜色。</p>}
            {side === "filter" && <p className="hint">Filter 滤镜：以后接上 Dream 梦境、Mono 黑白照片、Glitch 故障画面。</p>}
          </div>
        )}
        <button type="button" className="pl-pill back" onClick={() => usePlay.getState().go("construct")}>← Construct</button>
        <Tip id="garden" text="左边 Plant：选一棵你的花，在地上按住拖动播种。右键拖动旋转，滚轮缩放。底部时间轴可以跳过生长。" />
      </div>
      <GardenTimeline />
    </div>
  );
}
