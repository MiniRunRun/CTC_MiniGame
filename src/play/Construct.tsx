// Construct 造花 (player site, docs/GARDEN_UX.md §8): the row of the player's flowers, and the editor for one flower.
//   Row:    three flowers (previous · current · next), ◀ ▶, "+ 新花" from a family template, timeline = the middle
//           flower's life (sowing → death), "去种花 →" to the Botanical Garden.
//   Editor: the owner's Figma design (NewlyFormed, node 482:160), see the Editor section below. Hover a part →
//           it glows, click → selected (PartPickContext in scene/Plant.tsx).
// The editor edits the builder store (usePlant): the flower is loaded into it and saved back (playStore).
import { LookSwitch } from "./LookSwitch";
import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import PartFocus from "../scene/PartFocus";
import Plant, { PartPickContext, PlantView, type PartPick } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { CLASSES, classify, needsOf } from "../plant/taxonomy";
import { cycleDays, timingOf } from "../plant/growth";
import { randomizeInFamily } from "../plant/randomize";
import { usePlant } from "../state/store";
import { PART_SECTIONS, PartForm, PartStyle } from "../ui/Panel";
import { Slider } from "../ui/controls";
import { STARTERS, useLab, type Recipe } from "../lab/labStore";
import { usePlay } from "./playStore";
import { Tip } from "./Tip";
import { AxisTile, ViewBridge } from "./AxisTile";
import { usePlantThumbs } from "./Thumbs";
import CLASSIFICATION from "./classification.json";
import menuLine from "./figma/menu-line.svg";

/** The plant on `day` of its life, or finished (null). */
function grownTo(spec: PlantSpec, day: number | null): PlantSpec {
  return day === null ? spec : { ...spec, growth: { ...spec.growth, on: true, day } };
}
const lifeOf = (spec: PlantSpec) => cycleDays(timingOf(spec.growth, shapesOf(spec)).timing);

/** One plant's life on the shared tick timeline: the finished plant (null) at the far right. */
export function LifeTimeline({ life, day, onDay }: { life: number; day: number | null; onDay: (d: number | null) => void }) {
  const d = day ?? life;
  const f = life > 0 ? Math.min(1, d / life) : 1;
  return (
    <TickTimeline value={d} max={Math.ceil(life)} step={0.5} label={<>{Math.round(f * 100)}%<br />{`${Math.round(life)} Days`}</>}
      onChange={(v) => onDay(v >= Math.ceil(life) ? null : v)} />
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
        <span className="pl-pill on">Construct</span>
        <span className="pl-title">{mid ? mid.name : "No flowers yet"}</span>
        <button type="button" className="pl-pill go" disabled={!flowers.length} onClick={() => go("garden")}>Garden →</button>
      </div>
      <div className="pl-stage">
        <Canvas camera={{ position: [0, 0.75, 3.4], fov: 38 }} dpr={[1, 2]}>
          <color attach="background" args={["#ffffff"]} />
          <StudioLights />
          {slots.map(({ f, x, i }) => (
            <group key={f.id} position={[x, 0, 0]} scale={i === current ? 1 : 0.7} onClick={(e) => { e.stopPropagation(); i === current ? edit(f.id) : setCurrent(i); }}>
              <PlantView spec={i === current ? grownTo(f.spec, day) : f.spec} />
            </group>
          ))}
          <OrbitControls makeDefault target={[0, 0.45, 0]} enablePan={false} enableZoom={false} minPolarAngle={1.1} maxPolarAngle={1.55} />
        </Canvas>
        <button type="button" className="pl-arrow left" disabled={current <= 0} onClick={() => setCurrent(current - 1)}>◀</button>
        <button type="button" className="pl-arrow right" disabled={current >= flowers.length - 1} onClick={() => setCurrent(current + 1)}>▶</button>
        <div className="pl-row-actions">
          {mid && <button type="button" className="pl-pill" onClick={() => edit(mid.id)}>✎ Edit {mid.name}</button>}
          <button type="button" className="pl-pill" onClick={() => setPicking(!picking)}>+ New flower</button>
          {mid && <button type="button" className="pl-pill quiet" onClick={() => window.confirm(`Delete ${mid.name}?`) && removeFlower(mid.id)}>Delete</button>}
          <span className="pl-count">{flowers.length ? `${current + 1} / ${flowers.length}` : ""}</span>
        </div>
        {picking && (
          <div className="pl-float pl-templates">
            <b>Pick a species</b>
            <div className="pl-chips">
              {CLASSES.map((c, i) => (
                <button key={c.id} type="button" className="pl-chip" onClick={() => { setPicking(false); newFlower(i); }}>{c.en}</button>
              ))}
            </div>
          </div>
        )}
        <Tip id="construct" text="These are your flowers. Edit the middle one or make a new flower. When ready, go to the Garden (top right)." />
      </div>
      {mid && <LifeTimeline life={life} day={day} onDay={setDay} />}
    </div>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────────────────────────────────────

type Pick = PartName | "whole";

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


// ─── Editor (Figma "NewlyFormed" 482:160) ─────────────────────────────────────────────────────────────────
// Top: XYZ tile, plant data tile (family + sun / water / wind), "Name your Flower", navigation + menu.
// Left "Plant Form": Randomizer, Parts (Whole · Leaves · Petals / Stem · Huaxin 花心 · Hualei 花蕾), Structure,
// Advanced (the picked part's shape sliders). Right "Styling": Randomizer (a random recipe), recipes, the part's
// color and material. Bottom: "Save Your Preset", and a tick timeline of the flower's life.

const GRID_PARTS: { value: Pick; label: string }[] = [
  { value: "whole", label: "Whole" },
  { value: "leaves", label: "Leaves" },
  { value: "petals", label: "Petals" },
  { value: "stem", label: "Stem" },
  { value: "center", label: "Huaxin" },
  { value: "sepals", label: "Hualei" },
];
const STRUCTURES = [
  { value: "single", label: "Single" },
  { value: "branched", label: "Branches" },
  { value: "spike", label: "Spike" },
  { value: "cluster", label: "Cluster" },
  { value: "none", label: "None" },
  { value: "tree", label: "Tree" },
] as const;

/** Plant data tile: which family the plant reads as, and what it needs (sun, water, wind). */
function DataTile({ spec }: { spec: PlantSpec }) {
  const matches = useMemo(() => classify(shapesOf(spec)), [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const needs = useMemo(() => needsOf(spec, matches), [spec, matches]);
  const rows: [string, number][] = [["Sun", needs.sun[1]], ["Water", needs.water[1]], ["Wind", needs.wind]];
  return (
    <div className="ed-tile ed-data" title={`${matches[0].cls.en} · ${Math.round(matches[0].score * 100)}%`}>
      <b>{matches[0].cls.en}</b>
      {rows.map(([icon, v]) => (
        <span key={icon} className="ed-need"><i>{icon}</i><span><em style={{ width: `${Math.round(v)}%` }} /></span></span>
      ))}
    </div>
  );
}

/** Navigation pill + menu (☰). */
function EditorNav({ back }: { back: () => void }) {
  const [open, setOpen] = useState(false);
  const toGarden = () => {
    if (window.confirm("Go to the garden without saving?")) usePlay.setState({ editing: null, screen: "garden" });
  };
  return (
    <div className="ed-nav">
      <div className="ed-navpill">
        <button type="button" title="Construct" onClick={back}>←</button>
        <button type="button" title="Garden" onClick={toGarden}>🌱</button>
        <button type="button" title="Tips" onClick={() => usePlay.setState({ seen: {} })}>?</button>
      </div>
      <button type="button" className="ed-menu" aria-label="Menu" onClick={() => setOpen(!open)}>
        <img src={menuLine} alt="" /><img src={menuLine} alt="" /><img src={menuLine} alt="" />
      </button>
      {open && (
        <div className="ed-menu-list" onClick={() => setOpen(false)}>
          <button type="button" onClick={back}>← Construct</button>
          <button type="button" onClick={toGarden}>Garden</button>
          <button type="button" onClick={() => usePlay.setState({ seen: {} })}>Show tips again</button>
          <LookSwitch className="ed-menu-look" />
        </div>
      )}
    </div>
  );
}

/** A panel section with a centered tab on top, joined to the body (the design's "Union" shape). Clicking the tab folds
 *  the section into a pill (its neck to the block above lets go) or unfolds it: the neck grows back first, then the
 *  body opens with the entrance morph (drop → pill → full). States: open (as first shown), opened (unfolded by a
 *  click: plays the morph), closing (folding: reverse morph, then shut), shut (only the tab pill). CSS: play.css,
 *  "Folding sections". */
type Fold = "open" | "opened" | "closing" | "shut";
const FOLD_MS = 340;
function Sec({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  const [fold, setFold] = useState<Fold>("open");
  useEffect(() => {
    if (fold !== "closing") return;
    const t = setTimeout(() => setFold("shut"), FOLD_MS);
    return () => clearTimeout(t);
  }, [fold]);
  const toggle = () => setFold((f) => (f === "shut" || f === "closing" ? "opened" : "closing"));
  const shut = fold === "shut" || fold === "closing";
  return (
    <section className={`ed-sec ${className} ${fold === "open" ? "" : fold}`}>
      <span className="ed-tab" role="button" tabIndex={0} aria-expanded={!shut} onClick={toggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>{title}</span>
      <div className="ed-fold"><div className="ed-body">{children}</div></div>
    </section>
  );
}

/** Bottom timeline: ticks across the flower's life, black up to today; drag or click to scrub. */
/** The timeline on every player screen (editor, flower list, garden): a full-width grey bar of ticks, black up to
 *  now, with the current mark and its label above it. */
export function TickTimeline({ value, max, step, label, onChange, onRelease }: {
  value: number; max: number; step: number; label: React.ReactNode; onChange: (v: number) => void; onRelease?: () => void;
}) {
  const ticks = 23;
  const f = max > 0 ? Math.min(1, Math.max(0, value / max)) : 1;
  const cur = Math.round(f * (ticks - 1));
  return (
    <div className="ed-timeline">
      <div className={f > 0.85 ? "ed-now end" : "ed-now"} style={{ left: `calc(24px + ${cur / (ticks - 1)} * (100% - 48px))` }}>
        <span className="ed-tick past" />
        <span>{label}</span>
      </div>
      <div className="ed-bar">
        <div className="ed-ticks">
          {Array.from({ length: ticks }, (_, i) => <span key={i} className={i <= cur ? "ed-tick past" : "ed-tick"} />)}
        </div>
        <input type="range" min={0} max={max} step={step} value={Math.min(value, max)} aria-label="Timeline"
          onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onRelease} onKeyUp={onRelease} />
      </div>
    </div>
  );
}

/** Classification (top center, above the name): the owner's plant presets (src/play/classification.json, sent from the Builder's "My presets" →
 *  "Player classification") as thumbnails. Until that file has plants, one preset per plant family. Picking one loads
 *  its form and style into the flower being edited (its growth state stays). */
const CLASS_LIST: { key: string; name: string; spec: PlantSpec }[] = (() => {
  const own = CLASSIFICATION as { name: string; spec: PlantSpec }[];
  const list = own.length ? own : CLASSES.map((c) => ({ name: c.en, spec: c.preset }));
  return list.map((f, i) => ({ key: `${i}:${f.name}`, name: f.name, spec: f.spec }));
})();
function Classification({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const { thumb, baker } = usePlantThumbs(CLASS_LIST);
  const pick = (f: (typeof CLASS_LIST)[number]) => {
    setPicked(f.key);
    usePlant.setState((st) => ({ spec: { ...f.spec, growth: st.spec.growth } }));
  };
  // A drawer across the top of the screen, above everything. The "Classification" tab hangs from it; clicking the
  // tab pulls the drawer up (only the tab stays) or back down.
  return (
    <div className={open ? "ed-drawer open" : "ed-drawer"}>
      <div className="ed-drawer-body" aria-hidden={!open}>
        <div className="ed-class-row" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
          {CLASS_LIST.map((f) => {
            const url = thumb(f.key);
            return (
              <button key={f.key} type="button" tabIndex={open ? 0 : -1} className={picked === f.key ? "on" : ""} title={f.name} onClick={() => pick(f)}>
                {url ? <img src={url} alt={f.name} /> : <i />}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" className="ed-drawer-tab" aria-expanded={open} onClick={onToggle}>Classification</button>
      {baker}
    </div>
  );
}

/** The design is a 1728 × 1117 frame: the editor UI is laid out at that size and zoomed to fit the window. */
const FRAME = { w: 1728, h: 1117 };
function useFrameScale() {
  const get = () => Math.min(window.innerWidth / FRAME.w, window.innerHeight / FRAME.h);
  const [k, setK] = useState(get);
  useEffect(() => {
    const on = () => setK(get());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return k;
}

export function FlowerEditor() {
  const editing = usePlay((s) => s.flowers.find((f) => f.id === s.editing));
  const [name, setName] = useState(editing?.name ?? "");
  const [hover, setHover] = useState<PartName | null>(null);
  const [sel, setSel] = useState<Pick>("whole");
  const spec = usePlant((s) => s.spec);
  const mode = spec.architecture.mode;
  const life = useMemo(() => lifeOf(spec), [spec.growth.auto, spec.growth.timing, spec.architecture, spec.parts]);
  const day = spec.growth.on ? spec.growth.day : null;
  const setDay = (d: number | null) => usePlant.getState().update("growth", d === null ? { on: false } : { on: true, day: d, underground: false });
  const pick: PartPick = { hover, selected: sel === "whole" ? null : sel, onHover: setHover, onPick: setSel };
  const back = () => {
    if (window.confirm("Leave without saving?")) usePlay.setState({ editing: null, screen: "construct" });
  };
  const labRecipes = useLab((st) => st.recipes);
  const randomStyle = () => {
    const all = [...STARTERS, ...labRecipes];
    applyRecipe(all[Math.floor(Math.random() * all.length)], sel);
  };
  const height = spec.parts.stem.shape.length;
  const k = useFrameScale();
  const [drawer, setDrawer] = useState(true);
  return (
    <div className="pl-screen ed">
      <Canvas className="ed-canvas" camera={{ position: [0.9, height * 0.8 + 0.4, 1.7], fov: 40 }} dpr={[1, 2]} onPointerMissed={() => setSel("whole")}>
        <color attach="background" args={["#ffffff"]} />
        <StudioLights />
        <PartPickContext.Provider value={pick}>
          <Plant />
          <PartFocus />
        </PartPickContext.Provider>
        <OrbitControls makeDefault target={[0, height * 0.6, 0]} enablePan={false} minDistance={0.25} maxDistance={5} />
        <ViewBridge />
      </Canvas>

      <div className={drawer ? "ed-ui drawer-open" : "ed-ui"} style={{ zoom: k, width: `${100 / k}vw`, height: `${100 / k}vh` }}>
      <div className="ed-tiles"><AxisTile /><DataTile spec={spec} /></div>
      <Classification open={drawer} onToggle={() => setDrawer(!drawer)} />
      <input className="ed-name" value={name} placeholder="Name your Flower" onChange={(e) => setName(e.target.value)} />
      <EditorNav back={back} />

      <aside className="ed-panel left">
        <div className="ed-head">Plant Form</div>
        <Sec title="Parts">
          <div className="ed-grid">
            {GRID_PARTS.map((t) => (
              <button key={t.value} type="button" className={sel === t.value ? "on" : ""} onClick={() => setSel(t.value)}
                onMouseEnter={() => t.value !== "whole" && setHover(t.value)} onMouseLeave={() => setHover(null)}>{t.label}</button>
            ))}
          </div>
        </Sec>
        <Sec title="Structure">
          <div className="ed-grid">
            {STRUCTURES.map((t) => (
              <button key={t.value} type="button" className={mode === t.value ? "on" : ""} onClick={() => usePlant.getState().update("architecture", { mode: t.value })}>{t.label}</button>
            ))}
          </div>
        </Sec>
        <Sec title="Advanced" className="grow">
          <div className="pl-editor ed-adv">
            {sel !== "whole" ? <PartForm part={sel} /> : mode === "spike" || mode === "cluster" ? (
              <Slider label="Flowers" value={spec.architecture.flowers} min={3} max={30} step={1} onChange={(flowers) => usePlant.getState().update("architecture", { flowers })} />
            ) : null}
          </div>
        </Sec>
        <button type="button" className="ed-rand" onClick={() => usePlant.setState((st) => ({ spec: randomizeInFamily(st.spec) }))}>Randomizer</button>
      </aside>

      <aside className="ed-panel right">
        <div className="ed-head">Styling</div>
        <div className="ed-body ed-style">
          <div className="ed-style-scroll">
          <div className="ed-recipes">
            {[...STARTERS, ...labRecipes].map((r, k) => <RecipeTile key={k} r={r} onClick={() => applyRecipe(r, sel)} />)}
          </div>
          {sel !== "whole" && <div className="pl-editor"><PartStyle part={sel} /></div>}
          </div>
        </div>
        <button type="button" className="ed-rand" onClick={randomStyle}>Randomizer</button>
      </aside>

      <button type="button" className="ed-save" onClick={() => usePlay.getState().saveEditing(name)}>Save Your Preset</button>
      <Tip id="edit" text="Hover the flower: a part glows. Click to pick it. Shape it on the left, style it on the right. Name it, then save." />
      <LifeTimeline life={life} day={day} onDay={setDay} />
      </div>
    </div>
  );
}
