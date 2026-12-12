// Construct 造花 (player site, docs/GARDEN_UX.md §8): the row of the player's flowers, and the editor for one flower.
//   Row:    three flowers (previous · current · next), ◀ ▶, "+ 新花" from a family template, timeline = the middle
//           flower's life (sowing → death), "去种花 →" to the Botanical Garden.
//   Editor: the owner's Figma design (NewlyFormed, node 482:160), see the Editor section below. Hover a part →
//           it glows, click → selected (PartPickContext in scene/Plant.tsx).
// The editor edits the builder store (usePlant): the flower is loaded into it and saved back (playStore).
import { LabLinks, LookSwitch } from "./LookSwitch";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "@react-three/drei";
import PartFocus from "../scene/PartFocus";
import { PartPickContext, PlantView, type PartPick } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { BIG_PLANTS, CLASSES, bigCrown, classify } from "../plant/taxonomy";
import { RESPONSE_RANGES, derivedResponse, responseOf, responseWords, withResponse, type EnvResponse } from "../plant/response";
import { ENV_DEFAULT, lookOf, type Environment } from "../plant/environment";
import { create } from "zustand";
import { RenderSwitch } from "./RenderSwitch";
import SimpleStyle from "./SimpleStyle";
import { STAGES, cycleDays, stageOf, timingOf } from "../plant/growth";
import { randomizeLevel } from "../plant/randomize";
import { usePlant } from "../state/store";
import { PART_SECTIONS, PartForm, PartStyle } from "../ui/Panel";
import { Slider } from "../ui/controls";
import { STARTERS, useLab, type Recipe } from "../lab/labStore";
import { usePlay } from "./playStore";
import { Tip } from "./Tip";
import { AxisTile, ViewBridge } from "./AxisTile";
import { TileSpin, usePlantThumbs } from "./Thumbs";
import CLASSIFICATION from "./classification.json";
import PUSHED_PRESETS from "./presets.json";
import PUSHED_RECIPES from "./recipes.json";
import { usePresets } from "../state/presets";
import menuLine from "./figma/menu-line.svg";
import { createPortal } from "react-dom";
import { styledParts, styleShare } from "../garden/bloomStyle";
import { seedlingDays, setSeedlingOnly, shownSpec, useReveal } from "./reveal";
import { useGarden } from "../garden/gardenStore";

/** The plant on `day` of its life, or finished (null). */
function grownTo(spec: PlantSpec, day: number | null): PlantSpec {
  return day === null ? spec : { ...spec, growth: { ...spec.growth, on: true, day } };
}
const lifeOf = (spec: PlantSpec) => cycleDays(timingOf(spec.growth, shapesOf(spec)).timing);

/** One plant's life on the shared tick timeline: the finished plant (null) at the far right. Its life stages
 *  (Seed … Declining, plant/growth.ts) are named on the ruler, shown when the timeline is hovered. */
export function LifeTimeline({ spec, day, onDay }: { spec: PlantSpec; day: number | null; onDay: (d: number | null) => void }) {
  // Seedling only (reveal.ts): the ruler ends with the Seedling stage; its right end is the seedling as shown
  const seedling = useReveal((s) => s.seedling);
  const { life, marks } = useMemo(() => {
    const t = timingOf(spec.growth, shapesOf(spec)).timing;
    const end = cycleDays(t);
    const out: TimelineMark[] = [];
    let last = -1;
    for (let k = 0; k <= 400; k++) {
      const d = (k / 400) * end, st = stageOf(t, d);
      if (st !== last) { out.push({ at: d, name: STAGES[st].en }); last = st; }
    }
    if (seedling) { const cap = seedlingDays(spec).cap; return { life: cap, marks: out.filter((m) => m.at < cap) }; }
    return { life: end, marks: out };
  }, [spec, seedling]);
  const d = Math.min(day ?? life, life);
  const f = life > 0 ? Math.min(1, d / life) : 1;
  const max = seedling ? life : Math.ceil(life);
  return (
    <TickTimeline value={d} max={max} step={seedling ? 0.25 : 0.5} marks={marks}
      label={seedling ? <>Seedling · grow it in the Garden to see the rest <RevealToggle /></> : <>{Math.round(f * 100)}% · {`${Math.round(life)} Days`} <RevealToggle /></>}
      onChange={(v) => onDay(v >= max ? null : v)} />
  );
}
/** Seedling / Full grown switch, on the timeline's label. */
function RevealToggle() {
  const seedling = useReveal((s) => s.seedling);
  return (
    <button type="button" className="pl-reveal" aria-pressed={!seedling} title={seedling ? "Show the grown plant (for designing)" : "Show only the seedling"}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); setSeedlingOnly(!seedling); }}>
      {seedling ? "Show grown" : "Seedling only"}
    </button>
  );
}

function StudioLights() {
  return <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />;
}

/** Drag-to-turn for the middle flower only, in place (owner, 2026-12-09: "turn in place, but also up / down / left /
 *  right"). Left / right spins it about its own upright axis; up / down tips it toward or away from you, about its
 *  middle (PIVOT), up to ±70°. It follows the drag; a fling coasts and slows down. */
type SpinState = { angle: number; tilt: number; vel: number; vtilt: number; drag: boolean; x: number; y: number; t: number };
const PIVOT = 0.45, TILT_MAX = 1.22;
function Spin({ spin, active = true, children }: { spin: React.RefObject<SpinState>; active?: boolean; children: React.ReactNode }) {
  const tip = useRef<THREE.Group>(null), turn = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const st = spin.current;
    if (!st.drag) {
      st.angle += st.vel * dt;
      st.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, st.tilt + st.vtilt * dt));
      const k = Math.exp(-dt * 3.5);
      st.vel *= k;
      st.vtilt *= k;
    }
    if (tip.current) tip.current.rotation.x = active ? st.tilt : 0;
    if (turn.current) turn.current.rotation.y = active ? st.angle : 0;
  });
  return (
    <group position={[0, PIVOT, 0]} ref={tip}>
      <group position={[0, -PIVOT, 0]}>
        <group ref={turn}>{children}</group>
      </group>
    </group>
  );
}
/** One flower in the row: grown to `day` (null = its right end: finished, or the seedling when Seedling only). */
function RowPlant({ spec, day }: { spec: PlantSpec; day: number | null }) {
  const seedling = useReveal((s) => s.seedling);
  const shown = useMemo(() => (day === null ? shownSpec(spec, seedling) : grownTo(seedling ? shownSpec(spec, true) : spec, seedling ? Math.min(day, seedlingDays(spec).cap) : day)), [spec, day, seedling]);
  // a seedling is about 0.3 tall: shown 2.2× so it fills the row's view like a grown flower does
  return <group scale={seedling ? 2.2 : 1}><PlantView spec={shown} /></group>;
}
/** The flower row's sliding position (see ConstructRow). */
type RowView = { v: number; from: number; to: number; t: number };
const ROW_TIME = 0.7, ROW_GAP = 1.25;
/** Offset from the middle, the short way round a row of n (n ≥ 3 wraps). */
const relOf = (d: number, n: number) => ((((d + n / 2) % n) + n) % n) - n / 2;
/** cubic-bezier(0.55, 0, 0.45, 1), the owner's slow-in / slow-out curve, solved for x by bisection. */
function easeRow(x: number) {
  const b = (t: number, a: number, c: number) => 3 * a * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + t ** 3;
  let lo = 0, hi = 1;
  for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (b(m, 0.55, 0.45) < x) lo = m; else hi = m; }
  const t = (lo + hi) / 2;
  return b(t, 0, 1);
}
function RowDriver({ view }: { view: React.RefObject<RowView> }) {
  useFrame((_, dt) => {
    const r = view.current;
    if (r.t >= 1) return;
    r.t = Math.min(1, r.t + Math.min(dt, 0.05) / ROW_TIME);
    r.v = r.from + (r.to - r.from) * easeRow(r.t);
  }, -1);
  return null;
}
function RowItem({ i, n, view, onClick, children }: { i: number; n: number; view: React.RefObject<RowView>; onClick: (e: ThreeEvent<MouseEvent>) => void; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    const o = g.current;
    if (!o) return;
    const d = n >= 3 ? relOf(i - view.current.v, n) : i - view.current.v;
    o.position.x = d * ROW_GAP;
    o.scale.setScalar(1 - 0.3 * Math.min(1, Math.abs(d))); // the middle one full size, the neighbours 70%
    o.visible = Math.abs(d) < 2;
  });
  return <group ref={g} onClick={onClick}>{children}</group>;
}

/** The fixed camera looks at the flowers' middle height (it used to be the orbit target). */
function LookAt({ y }: { y: number }) {
  const camera = useThree((st) => st.camera);
  useLayoutEffect(() => { camera.lookAt(0, y, 0); }, [camera, y]);
  return null;
}

// ─── Row ────────────────────────────────────────────────────────────────────────────────────────────────────

export function ConstructRow() {
  const flowers = usePlay((s) => s.flowers);
  const current = usePlay((s) => s.current);
  const { setCurrent, edit, newFlower, go, removeFlower } = usePlay.getState();
  const [day, setDay] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [asking, setAsking] = useState<string | null>(null); // flower id whose Delete is being asked
  const mid = flowers[current];
  const life = useMemo(() => (mid ? lifeOf(mid.spec) : 100), [mid]);
  // Owner, 2026-12-09: "arrows on both sides; turning turns only the flower in the middle, so the presets aren't
  // stuck together". The row wraps around (with 3+ flowers the neighbours wrap too), so both arrows always work, and
  // dragging turns only the middle flower in place, any direction (Spin); the side ones and the camera stay put.
  const n = flowers.length;
  const wrap = (i: number) => (i + n) % n;
  // Switching slides the row (owner, 2026-12-09: "the scroll animation eases in and out like before"): `view` is the
  // row's position in flower units, eased from where it is to the new flower over ROW_TIME on the owner's
  // slow-in / slow-out curve, the short way round. Flowers within two places of the old or the new middle are drawn;
  // RowItem places and sizes each one from `view` every frame.
  const view = useRef<RowView>({ v: current, from: current, to: current, t: 1 });
  const [prev, setPrev] = useState(current);
  useEffect(() => {
    const r = view.current;
    const d = n >= 3 ? relOf(current - r.v, n) : current - r.v;
    Object.assign(r, { from: r.v, to: r.v + d, t: 0 });
    const timer = setTimeout(() => setPrev(current), ROW_TIME * 1000 + 50);
    return () => clearTimeout(timer);
  }, [current, n]);
  const drawn = new Set<number>();
  for (const c of [prev, current]) for (let off = -2; off <= 2; off++) {
    const i = n >= 3 ? wrap(c + off) : c + off;
    if (flowers[i]) drawn.add(i);
  }
  const spin = useRef<SpinState>({ angle: 0, tilt: 0, vel: 0, vtilt: 0, drag: false, x: 0, y: 0, t: 0 });
  useEffect(() => { Object.assign(spin.current, { angle: 0, tilt: 0, vel: 0, vtilt: 0 }); }, [current]);
  const onDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).tagName !== "CANVAS" || e.button !== 0) return;
    Object.assign(spin.current, { drag: true, x: e.clientX, y: e.clientY, t: performance.now(), vel: 0, vtilt: 0 });
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const st = spin.current;
    if (!st.drag) return;
    const now = performance.now(), dt = Math.max(0.008, (now - st.t) / 1000);
    const d = (e.clientX - st.x) * 0.012, dy = (e.clientY - st.y) * 0.01;
    st.angle += d;
    st.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, st.tilt + dy));
    st.vel = d / dt;
    st.vtilt = dy / dt;
    st.x = e.clientX;
    st.y = e.clientY;
    st.t = now;
  };
  // Scroll to switch (owner, 2026-12-09): wheel or trackpad, down / right = next flower, up / left = previous. The
  // amounts add up until one step's worth (STEP), then a short pause, so one trackpad swipe moves one flower.
  const wheel = useRef({ sum: 0, until: 0 });
  const onWheel = (e: React.WheelEvent) => {
    if (n < 2 || (e.target as HTMLElement).closest(".pl-float")) return; // the species picker scrolls itself
    const w = wheel.current, now = performance.now();
    if (now < w.until) return;
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    w.sum += e.deltaMode === 1 ? d * 30 : d;
    if (Math.abs(w.sum) < 60) return;
    setCurrent(wrap(current + Math.sign(w.sum)));
    w.sum = 0;
    w.until = now + 450;
  };
  const onUp = () => {
    const st = spin.current;
    if (performance.now() - st.t > 80) { st.vel = 0; st.vtilt = 0; } // held still before letting go: no fling
    st.drag = false;
  };
  return (
    <div className="pl-screen">
      <div className="pl-top">
        <span className="pl-pill on">Construct</span>
        <span className="pl-title">{mid ? mid.name : "No flowers yet"}</span>
        <button type="button" className="pl-pill go" disabled={!flowers.length} onClick={() => go("garden")}>Garden →</button>
      </div>
      <div className="pl-stage" onWheel={onWheel}>
        <Canvas camera={{ position: [0, 0.75, 3.4], fov: 38 }} dpr={[1, 2]} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ cursor: "grab", touchAction: "none" }}>
          <color attach="background" args={["#ffffff"]} />
          <StudioLights />
          <RowDriver view={view} />
          {[...drawn].map((i) => {
            const f = flowers[i];
            return (
              <RowItem key={f.id} i={i} n={n} view={view}
                onClick={(e) => { e.stopPropagation(); if (e.delta > 4) return; i === current ? edit(f.id) : setCurrent(i); }}>
                <Spin spin={spin} active={i === current}><RowPlant spec={f.spec} day={i === current ? day : null} /></Spin>
              </RowItem>
            );
          })}
          <LookAt y={0.45} />
        </Canvas>
        <button type="button" className="pl-arrow left" aria-label="Previous flower" disabled={n < 2} onClick={() => setCurrent(wrap(current - 1))}>◀</button>
        <button type="button" className="pl-arrow right" aria-label="Next flower" disabled={n < 2} onClick={() => setCurrent(wrap(current + 1))}>▶</button>
        <div className="pl-row-actions">
          {mid && <button type="button" className="pl-pill" onClick={() => edit(mid.id)}>✎ Edit {mid.name}</button>}
          <button type="button" className="pl-pill" onClick={() => { setAsking(null); setPicking(!picking); }}>+ New flower</button>
          {mid && <button type="button" className="pl-pill quiet" onClick={() => { setPicking(false); setAsking(null); usePlay.getState().duplicateFlower(mid.id); }}>Duplicate</button>}
          {mid && <button type="button" className={asking === mid.id ? "pl-pill quiet on" : "pl-pill quiet"} onClick={() => { setPicking(false); setAsking(asking === mid.id ? null : mid.id); }}>Delete</button>}
          <span className="pl-count">{flowers.length ? `${current + 1} / ${flowers.length}` : ""}</span>
        </div>
        {/* Delete asks in the page (owner, 2026-12-09): window.confirm never shows in some embedded browsers. */}
        {mid && asking === mid.id && (
          <div className="pl-float pl-templates pl-ask" role="dialog" aria-label={`Delete ${mid.name}`}>
            <b>Delete {mid.name}? This can't be undone.</b>
            <div className="ed-ask-row">
              <button type="button" className="ed-ask-save" onClick={() => { setAsking(null); removeFlower(mid.id); }}>Delete</button>
              <button type="button" onClick={() => setAsking(null)}>Cancel</button>
            </div>
          </div>
        )}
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
      {mid && <LifeTimeline spec={mid.spec} day={day} onDay={setDay} />}
    </div>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────────────────────────────────────

type Pick = PartName | "whole";

/** Player names for the owner's saved Looks that were saved with only a number (owner, 2026-12-10: names should say
 *  how it looks). Display only: the Lab rewrites recipes.json from its own list on every save. */
const LOOK_NAME: Record<string, string> = { "1": "Pearl Chrome Scales", "4": "Retro Chrome Wood" };
const lookName = (r: Recipe) => LOOK_NAME[r.name] ?? r.name.replace(/^In · /, "");

/** A recipe as a picture tile: the saved thumbnail, or the A color ramp for starters (shared with the garden). */
export function RecipeTile({ r, onClick }: { r: Recipe; onClick: () => void }) {
  return (
    <button type="button" className="pl-recipe" onClick={onClick} title={lookName(r)}>
      {r.thumb ? <img src={r.thumb} alt="" /> : <i style={{ background: `linear-gradient(135deg, ${r.a.color.ramp.join(",")})` }} />}
      <span>{lookName(r)}</span>
    </button>
  );
}

/** A Lab recipe → one part (or every part): color, material, mix. A recipe's motion is not applied: the player's
 *  Styling has no Motion (owner, 2026-12-10), so a Look never starts an animation the player can't turn off. */
/** keepStyle: the Styling Randomizer, which leaves the locked layers alone (a picked recipe sets everything). */
function applyRecipe(r: Recipe, target: Pick, keepStyle = false) {
  const parts = target === "whole" ? PART_SECTIONS.map((s) => s.part) : [target];
  const setPart = usePlant.getState().setPart;
  const lock = keepStyle ? useLocks.getState().style : [];
  for (const part of parts) {
    if (!lock.includes("color")) setPart(part, "color", r.a.color);
    if (!lock.includes("material")) {
      setPart(part, "material", { ...r.a.material, simple: undefined }); // a Look starts the simple choices afresh
      setPart(part, "mix", r.mix);
    }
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
  { value: "center", label: "Center" },
  { value: "sepals", label: "Buds" },
  { value: "fruit", label: "Fruit" },
];
const STRUCTURES = [
  { value: "single", label: "Single" },
  { value: "branched", label: "Branches" },
  { value: "spike", label: "Spike" },
  { value: "cluster", label: "Cluster" },
  { value: "none", label: "None" },
  { value: "tree", label: "Tree" },
  { value: "crown", label: "Crown" }, // big foliage: palm, banana, bird of paradise, cycad (2026-12-10)
] as const;

/** Plant data tile: which family the plant reads as, and what it needs (sun, water, wind). */
/** Advanced with Whole picked (owner, 2026-12-10: it was almost empty): the plant's main proportions in one place.
 *  Each slider is the same setting as in its part (Stem, Leaves, Petals), so they stay in step. */
function WholeForm({ spec }: { spec: PlantSpec }) {
  const { setPart, update } = usePlant.getState();
  const st = spec.parts.stem.shape, mode = spec.architecture.mode;
  return (
    <>
      <Slider label="Height" value={st.length} min={0.1} max={4} step={0.01} onChange={(length) => setPart("stem", "shape", { length })} />
      <Slider label="Lean" value={st.lean} min={0} max={60} step={1} onChange={(lean) => setPart("stem", "shape", { lean })} />
      {st.lean > 0 && <Slider label="Lean direction" value={st.leanDirection} min={0} max={360} step={1} onChange={(leanDirection) => setPart("stem", "shape", { leanDirection })} />}
      {(mode === "branched" || mode === "tree") && <Slider label="Branches" value={st.branches} min={1} max={6} step={1} onChange={(branches) => setPart("stem", "shape", { branches })} />}
      {(mode === "spike" || mode === "cluster") && <Slider label="Flowers" value={spec.architecture.flowers} min={3} max={30} step={1} onChange={(flowers) => update("architecture", { flowers })} />}
      {mode === "crown" && <CrownForm spec={spec} />}
      <Slider label="Leaves" value={spec.parts.leaves.shape.count} min={0} max={60} step={1} onChange={(count) => setPart("leaves", "shape", { count })} />
      <Slider label="Leaf size" value={spec.parts.leaves.shape.size} min={0.04} max={LEAF_MAX} step={0.005} onChange={(size) => setPart("leaves", "shape", { size })} />
      {mode !== "none" && <Slider label="Flower size" value={spec.parts.petals.shape.size} min={0.05} max={0.4} step={0.005} onChange={(size) => setPart("petals", "shape", { size })} />}
    </>
  );
}

/** Longest leaf the sliders reach: 1.8 m for palm fronds and banana leaves (was 0.3 before the big plants, 2026-12-10). */
const LEAF_MAX = 1.8;
/** Crown structure (big foliage, 2026-12-10): the bunch stalks that carry the flowers and fruits. */
function CrownForm({ spec }: { spec: PlantSpec }) {
  const { setPart, update } = usePlant.getState();
  const a = spec.architecture, st = spec.parts.stem.shape;
  const autoLen = Math.max(0.15, st.length * 0.25 + spec.parts.leaves.shape.size * 0.55);
  return (
    <>
      <Slider label="Bunches" value={st.branches} min={1} max={6} step={1} onChange={(branches) => setPart("stem", "shape", { branches })} />
      <Slider label="Flowers" value={a.flowers} min={1} max={30} step={1} onChange={(flowers) => update("architecture", { flowers })} />
      <Slider label="Bunch length" value={a.bunchLength ?? autoLen} min={0.03} max={1.6} step={0.01} onChange={(bunchLength) => update("architecture", { bunchLength })} />
      <Slider label="Bunch hang" value={a.bunchHang ?? 0.8} min={0} max={1} step={0.01} onChange={(bunchHang) => update("architecture", { bunchHang })} />
    </>
  );
}

/** Big plants (palms, 3 m) don't fit the camera set for a flower: when the plant's size changes a lot, the editor
 *  camera backs off (or comes closer) along its own direction and aims at the plant's middle. */
function FitBig({ spec }: { spec: PlantSpec }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update: () => void } | null };
  const s = spec.parts, h = s.stem.shape.length;
  // rough height of the whole plant: a crown's leaves rise above the trunk
  // Seedling only (reveal.ts): framed close on the seedling (about 0.3 tall) instead
  const seedling = useReveal((st) => st.seedling);
  const size = seedling ? 0.42 : Math.max(0.6, bigCrown(spec) ? h + s.leaves.shape.size * 0.75 : h);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!controls) return;
    const was = last.current;
    last.current = size;
    if (!seedling && (was === null ? size < 1.6 : size / was < 1.35 && was / size < 1.35)) return; // the first flower keeps its view
    if (seedling && was === size) return;
    const target = new THREE.Vector3(0, size * 0.5, 0);
    const dir = camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(target).addScaledVector(dir, size * 1.7 + 0.5);
    controls.target.copy(target);
    controls.update();
  }, [size, controls]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Family and environment response (owner, 2026-12-10): how this plant takes the garden's sun, water and wind, worked
 *  out from its form (plant/response.ts) and shown as a few words. Adjust opens sliders; a moved slider overrides
 *  only that value (the others keep following the form), Auto clears them all. */
const RESP_ROWS: { key: keyof EnvResponse; label: string; step: number; word: (v: number) => string }[] = [
  { key: "sunOpt", label: "Best sun", step: 1, word: (v) => (v >= 70 ? "Full sun" : v <= 38 ? "Shade" : "Part sun") },
  { key: "sunRange", label: "Sun range", step: 1, word: (v) => (v >= 32 ? "Wide" : v <= 16 ? "Narrow" : "Medium") },
  { key: "waterOpt", label: "Best water", step: 1, word: (v) => (v >= 68 ? "Wet" : v <= 35 ? "Dry" : "Moist") },
  { key: "waterRange", label: "Water range", step: 1, word: (v) => (v >= 32 ? "Hardy" : v <= 16 ? "Sensitive" : "Medium") },
  { key: "flex", label: "Wind bend", step: 0.05, word: (v) => (v >= 1.3 ? "Flexible" : v <= 0.7 ? "Sturdy" : "Medium") },
  { key: "turn", label: "Sun tracking", step: 0.05, word: (v) => (v >= 1.3 ? "Strong" : v <= 0.5 ? "Little" : "Medium") },
];
/** Family and environment response (owner, 2026-12-10). The response is saved with the flower when it is made (its
 *  family's values) and stays put while the form is edited; Adjust changes it by hand, Auto works it out again
 *  from the current form. Try opens the environment test (TryEnvPanel). */
function DataTile({ spec }: { spec: PlantSpec }) {
  const matches = useMemo(() => classify(shapesOf(spec)), [spec.parts, spec.architecture]); // eslint-disable-line react-hooks/exhaustive-deps
  const resp = useMemo(() => responseOf(spec), [spec]);
  const [open, setOpen] = useState<"adjust" | "try" | null>(null);
  const setResp = (patch: Partial<EnvResponse>) => usePlant.setState((st) => ({ spec: { ...st.spec, response: { ...responseOf(st.spec), ...patch } } }));
  const auto = derivedResponse(spec);
  const isAuto = (Object.keys(auto) as (keyof EnvResponse)[]).every((k) => auto[k] === resp[k]);
  useEffect(() => () => useTryEnv.setState({ on: false }), []);
  return (
    <div className="ed-tile ed-data" title={`${matches[0].cls.en} · ${Math.round(matches[0].score * 100)}%`}>
      <b>{matches[0].cls.en}</b>
      <span className="ed-resp-words">{responseWords(resp).map((w) => <span key={w}>{w}</span>)}</span>
      <span className="ed-resp-btns">
        <button type="button" className={open === "adjust" ? "ed-resp-btn on" : "ed-resp-btn"} onClick={() => setOpen(open === "adjust" ? null : "adjust")}>Adjust</button>
        <button type="button" className={open === "try" ? "ed-resp-btn on" : "ed-resp-btn"}
          onClick={() => { const o = open === "try" ? null : "try"; setOpen(o); useTryEnv.setState({ on: o === "try" }); }}>Try</button>
      </span>
      {open === "adjust" && (
        <div className="ed-resp">
          <p>How it takes the garden's sun, water and wind. It grows best near its best sun and water, and less well outside its range.</p>
          {RESP_ROWS.map((r) => {
            const [lo, hi] = RESPONSE_RANGES[r.key];
            const v = resp[r.key];
            // the word sits in the label (Construct hides slider values)
            return <Slider key={r.key} label={`${r.label}: ${r.word(v)}`} value={v} min={lo} max={hi} step={r.step} onChange={(x) => setResp({ [r.key]: x })} format={() => r.word(v)} />;
          })}
          <div className="ed-ask-row">
            <button type="button" disabled={isAuto} title="Work it out again from the current form" onClick={() => usePlant.setState((st) => ({ spec: { ...st.spec, response: derivedResponse(st.spec) } }))}>Auto</button>
          </div>
        </div>
      )}
      {open === "try" && <TryEnvPanel />}
    </div>
  );
}

// ── Environment test (owner, 2026-12-10) ────────────────────────────────────────────────────────────────────
// Try the flower in sun, water and wind right here: the preview plant takes the look the garden would give it
// (environment.ts lookOf with this flower's response). Only a preview: nothing here is saved with the flower.
const useTryEnv = create<{ on: boolean; env: Environment }>(() => ({ on: false, env: { ...ENV_DEFAULT } }));
function TryEnvPanel() {
  const env = useTryEnv((s) => s.env);
  const set = (patch: Partial<Environment>) => useTryEnv.setState({ env: { ...useTryEnv.getState().env, ...patch } });
  const word = (v: number, lo: string, hi: string) => (v <= 30 ? lo : v >= 70 ? hi : "Medium");
  return (
    <div className="ed-resp">
      <p>Try it in the garden's conditions. Only a preview: nothing here is saved.</p>
      <Slider label={`Sun: ${word(env.sun, "Shade", "Full sun")}`} value={env.sun} min={0} max={100} step={1} onChange={(sun) => set({ sun })} />
      <Slider label="Sun from" value={env.sunDir} min={0} max={360} step={1} onChange={(sunDir) => set({ sunDir })} />
      <Slider label={`Water: ${word(env.water, "Dry", "Wet")}`} value={env.water} min={0} max={100} step={1} onChange={(water) => set({ water })} />
      <Slider label={`Wind: ${word(env.wind, "Calm", "Strong")}`} value={env.wind} min={0} max={100} step={1} onChange={(wind) => set({ wind })} />
      <Slider label="Wind toward" value={env.windDir} min={0} max={360} step={1} onChange={(windDir) => set({ windDir })} />
      <div className="ed-ask-row">
        <button type="button" onClick={() => useTryEnv.setState({ env: { ...ENV_DEFAULT } })}>Reset</button>
      </div>
    </div>
  );
}
/** The editor's plant, with the test environment's look while Try is open. */
function EditorPlant() {
  const spec = usePlant((s) => s.spec);
  const { on, env } = useTryEnv();
  // On the timeline the preview shows the share of its Styling the garden will show at that stage (bloomStyle.ts,
  // owner 2026-12-10: "yes, preview it"); the finished plant (timeline at the right end) shows all of it.
  const withLife = useGarden((s) => s.bloomOnly);
  // Seedling only (reveal.ts): never past the seedling; the finished end of the timeline is the seedling
  const seedling = useReveal((s) => s.seedling);
  const aged = useMemo(() => {
    if (!seedling) return spec;
    const { show, cap } = seedlingDays(spec);
    return { ...spec, growth: { ...spec.growth, on: true, day: spec.growth.on ? Math.min(spec.growth.day, cap) : show, underground: false } };
  }, [spec, seedling]);
  const share = useMemo(() => (aged.growth.on && withLife ? styleShare(timingOf(aged.growth, shapesOf(aged)).timing, aged.growth.day) : 1),
    [aged, withLife]); // eslint-disable-line react-hooks/exhaustive-deps
  const staged = useMemo(() => (share >= 1 ? aged : { ...aged, parts: styledParts(aged.parts, share) }), [aged, share]);
  const shown = useMemo(() => (on ? { ...staged, look: lookOf(env, 0, undefined, responseOf(spec)) } : staged), [on, env, staged, spec]);
  return <PlantView spec={shown} />;
}

// ── Randomizer locks (owner, 2026-12-10) ────────────────────────────────────────────────────────────────────
// Chips under each Randomizer: what it must leave alone. Form: Structure, Stem, Leaves, Flower (petals, center,
// sepals and buds). Styling: Color, Material. The environment response and growth are always kept.
type FormLock = "structure" | "stem" | "leaves" | "flower";
type StyleLock = "color" | "material";
const useLocks = create<{ form: FormLock[]; style: StyleLock[] }>(() => ({ form: [], style: [] }));
function LockRow<T extends string>({ which, items }: { which: "form" | "style"; items: [T, string][] }) {
  const on = useLocks((s) => s[which]) as T[];
  const flip = (k: T) => {
    const cur = useLocks.getState()[which] as T[]; // the store's, not this render's: two quick clicks both count
    useLocks.setState({ [which]: cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k] });
  };
  return (
    <div className="ed-locks" role="group" aria-label="Keep when randomizing">
      <span>Keep</span>
      {items.map(([k, label]) => (
        <button key={k} type="button" aria-pressed={on.includes(k)} className={on.includes(k) ? "on" : ""} onClick={() => flip(k)}>{label}</button>
      ))}
    </div>
  );
}
function randomForm(spec: PlantSpec, level: "mild" | "medium" | "wild"): PlantSpec {
  const out = randomizeLevel(spec, level);
  const lock = useLocks.getState().form;
  const parts = { ...out.parts };
  const keep = (p: PartName) => { parts[p] = { ...parts[p], shape: spec.parts[p].shape, build: spec.parts[p].build } as never; };
  if (lock.includes("stem")) keep("stem");
  if (lock.includes("leaves")) keep("leaves");
  if (lock.includes("flower")) { keep("petals"); keep("center"); keep("sepals"); }
  return {
    ...out,
    parts,
    architecture: lock.includes("structure") ? spec.architecture : out.architecture,
    response: spec.response,
    growth: spec.growth,
  };
}

/** Navigation pill + menu (☰), top right. Owner, 2026-12-09: "the top-right panel must really work; nothing can be
 *  pressed now". Leaving used window.confirm, which some embedded browsers (like the app's preview pane) never show:
 *  the click then silently did nothing. Now leaving asks in the page itself (.ed-ask under the pill): Save (saves
 *  this flower, then goes), Don't save, Cancel. The pill's buttons are words, not faint icons. */
type Leave = "construct" | "garden";
function EditorNav({ save }: { save: () => void }) {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<Leave | null>(null);
  const go = (to: Leave) => usePlay.setState({ editing: null, screen: to });
  const tips = () => { setAsk(null); usePlay.setState({ seen: {} }); };
  const leave = (to: Leave) => { setOpen(false); setAsk(to); };
  return (
    <div className="ed-nav">
      <div className="ed-navpill">
        <button type="button" className={ask === "construct" ? "on" : ""} onClick={() => leave("construct")}>← Back</button>
        <button type="button" className={ask === "garden" ? "on" : ""} onClick={() => leave("garden")}>Garden</button>
        <button type="button" title="Show tips again" onClick={tips}>Tips</button>
      </div>
      <button type="button" className="ed-menu" aria-label="Menu" aria-expanded={open} onClick={() => { setAsk(null); setOpen(!open); }}>
        <img src={menuLine} alt="" /><img src={menuLine} alt="" /><img src={menuLine} alt="" />
      </button>
      {open && (
        <div className="ed-menu-list">
          <button type="button" onClick={() => leave("construct")}>← Construct</button>
          <button type="button" onClick={() => leave("garden")}>Garden</button>
          <button type="button" onClick={() => { setOpen(false); tips(); }}>Show tips again</button>
          <LookSwitch className="ed-menu-look" />
          <LabLinks className="ed-menu-labs" />
        </div>
      )}
      {ask && (
        <div className="ed-ask" role="dialog" aria-label="Leave the editor">
          <p>{ask === "garden" ? "Go to the garden." : "Back to Construct."} Save this flower first?</p>
          <div className="ed-ask-row">
            <button type="button" className="ed-ask-save" onClick={() => { save(); go(ask); setAsk(null); }}>Save</button>
            <button type="button" onClick={() => { go(ask); setAsk(null); }}>Don't save</button>
            <button type="button" onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** A panel section with a centered tab on top, joined to the body (the design's "Union" shape). Clicking the tab folds
 *  the section into a pill (its neck to the block above lets go) or unfolds it: the neck grows back, the height opens
 *  and the body is born from a drop under the tab (drop → pill → full), content fading in last.
 *  Owner, 2026-12-09: "the timing is odd: it should start very slowly and end very slowly". So all of it runs on ONE
 *  timeline with one ease-in-out over the whole run (Web Animations: effect-level easing; the shape's steps are
 *  linear between them, so nothing stops and restarts halfway). Folding plays the same timeline backwards.
 *  States: open, opening, closing (animating, layout open), shut (only the tab pill). CSS: play.css, "Folding sections". */
type Fold = "open" | "opening" | "closing" | "shut";
const FOLD = { open: 1150, close: 950, easing: "cubic-bezier(0.55, 0, 0.45, 1)" }; // owner: "the middle a little slower too"
const DROP = "inset(0 calc(50% - 4px) calc(100% - 8px) calc(50% - 4px) round 20px)";
const BODY_KF: Keyframe[] = [
  { clipPath: DROP, opacity: 0, offset: 0 },
  { clipPath: "inset(0 calc(50% - 20px) calc(100% - 40px) calc(50% - 20px) round 20px)", opacity: 1, offset: 0.22 },
  { clipPath: "inset(0 0 calc(100% - 40px) 0 round 20px)", opacity: 1, offset: 0.5 },
  { clipPath: "inset(0 0 0 0 round var(--r))", opacity: 1, offset: 1 },
];
const NECK_KF: Keyframe[] = [
  { transform: "scaleY(0) scaleX(0.4)", offset: 0 }, { transform: "none", offset: 0.2 }, { transform: "none", offset: 1 },
];
const CONTENT_KF: Keyframe[] = [{ opacity: 0, offset: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1, offset: 1 }];
function Sec({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  const [fold, setFold] = useState<Fold>("open");
  const sec = useRef<HTMLElement>(null), box = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  const anims = useRef<Animation[]>([]);
  useLayoutEffect(() => {
    if (fold !== "opening" && fold !== "closing") return;
    const s = sec.current, f = box.current, b = body.current;
    if (!s || !f || !b) return;
    const opening = fold === "opening";
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { setFold(opening ? "open" : "shut"); return; }
    // turned around mid-way: carry on from where the shape is now (directed progress of the run being replaced)
    const last = anims.current[0];
    let at = opening ? 0 : 1;
    if (last && last.playState === "running") {
      const t = Number(last.currentTime ?? 0), d = Number(last.effect?.getTiming().duration ?? 1);
      at = last.effect?.getTiming().direction === "reverse" ? 1 - t / d : t / d;
    }
    anims.current.forEach((a) => a.cancel());
    const h = f.offsetHeight; // layout is open in both states; offsetHeight is in the zoomed UI's own px (the rect is not)
    const o: KeyframeAnimationOptions = { duration: opening ? FOLD.open : FOLD.close, easing: FOLD.easing, direction: opening ? "normal" : "reverse", fill: "both" };
    const list = [
      f.animate([{ maxHeight: "0px", offset: 0 }, { maxHeight: "0px", offset: 0.12 }, { maxHeight: `${h}px`, offset: 1 }], o),
      b.animate(BODY_KF, o),
      ...[...b.children].map((c) => c.animate(CONTENT_KF, o)),
    ];
    const prev = s.previousElementSibling;
    if (prev) list.push(prev.animate(NECK_KF, { ...o, pseudoElement: "::after" }));
    list.forEach((a) => { a.currentTime = opening ? at * FOLD.open : (1 - at) * FOLD.close; });
    anims.current = list;
    let live = true;
    list[0].finished.then(() => {
      if (!live) return;
      list.forEach((a) => a.cancel());
      setFold(opening ? "open" : "shut");
    }, () => {});
    return () => { live = false; };
  }, [fold]);
  const shut = fold === "shut" || fold === "closing";
  const toggle = () => setFold(shut ? "opening" : "closing");
  return (
    <section ref={sec} className={`ed-sec ${className} ${fold === "open" ? "" : fold}`}>
      <span className="ed-tab" role="button" tabIndex={0} aria-expanded={!shut} onClick={toggle}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}>{title}</span>
      <div className="ed-fold" ref={box}><div className="ed-body" ref={body}>{children}</div></div>
    </section>
  );
}

/** The timeline on every player screen (editor, flower list, garden). Owner, 2026-12-09, with a reference of a dial
 *  ruler under a fixed needle: keep the grey bar of ticks (black = past), but
 *  - the info (e.g. "62% · 340 Days") always sits in the middle, above a fixed needle; the ruler moves under it
 *    (the whole span is twice the bar's width, so the current moment is always at the needle);
 *  - hovering the timeline doubles its height (growing upward, nothing else moves) and shows the names in the ruler
 *    (life stages such as "Declining"; the one at the needle in ink);
 *  - while the pointer is over it, scrolling turns the ruler like a dial (1px of scroll = 1px of ruler); dragging
 *    pulls it; a click moves that spot to the needle. Arrow keys step. */
export type TimelineMark = { at: number; name: string };
export function TickTimeline({ value, max, step, label, onChange, onRelease, marks = [] }: {
  value: number; max: number; step: number; label: React.ReactNode; onChange: (v: number) => void; onRelease?: () => void; marks?: TimelineMark[];
}) {
  const bar = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(600);
  // device pixels per bar px (the editor UI is CSS-zoomed) and the bar's left edge in device px, so every tick can
  // be put on a whole device pixel and drawn equally thick
  const [px, setPx] = useState({ k: 2, left: 0 });
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      setW(el.clientWidth);
      if (el.clientWidth) setPx({ k: (r.width / el.clientWidth) * dpr, left: r.left * dpr });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Owner, 2026-12-09: every line the same thickness, the same spacing. The gap and the line width are whole device
  // pixels (about 48 and 1.5 bar px), and the ruler's shift is snapped so each tick starts on a whole device pixel.
  const GAP = Math.max(4, Math.round(48 * px.k)) / px.k; // owner: fewer ticks, light grey (the past dark grey, not black)
  const LINE = Math.max(1, Math.round(1.5 * px.k)) / px.k;
  const count = Math.max(2, Math.round((w * 2) / GAP) + 1);
  const span = (count - 1) * GAP; // ruler length in the bar's own px, a whole number of gaps (about twice the bar)
  const snap = (x: number) => (Math.round(px.left + x * px.k) - px.left) / px.k; // → a whole device pixel on screen
  const mid = snap(w / 2);
  const f = max > 0 ? Math.min(1, Math.max(0, value / max)) : 1;
  const set = (v: number) => onChange(Math.min(max, Math.max(0, Math.round(v / step) * step)));
  const perPx = max > 0 ? max / span : 0;
  /** screen px → the bar's own px (the editor UI is CSS-zoomed) */
  const unzoom = () => { const el = bar.current; return el && el.clientWidth ? el.clientWidth / el.getBoundingClientRect().width : 1; };
  const drag = useRef<{ x: number; v: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);
  const idle = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    e.stopPropagation(); // not the Construct row's flower switch
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    set(value + (e.deltaMode === 1 ? d * 30 : d) * perPx);
    clearTimeout(idle.current);
    if (onRelease) idle.current = window.setTimeout(onRelease, 400);
  };
  const stage = marks.length ? marks.reduce((cur, m) => (m.at <= value + 1e-6 ? m : cur), marks[0]) : null;
  const named = marks.map((m, k) => {
    const to = k + 1 < marks.length ? marks[k + 1].at : max;
    return { ...m, mid: (m.at + to) / 2, wide: ((to - m.at) / Math.max(max, 1e-6)) * span };
  });
  return (
    <div className={dragging ? "ed-timeline active" : "ed-timeline"} onWheel={onWheel}>
      <div className="ed-info">{label}</div>
      <div className="ed-bar" ref={bar} role="slider" tabIndex={0} aria-label="Timeline" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}
        onPointerDown={(e) => { drag.current = { x: e.clientX, v: value, moved: false }; setDragging(true); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => {
          const g = drag.current;
          if (!g) return;
          const dx = (e.clientX - g.x) * unzoom();
          if (Math.abs(dx) > 3) g.moved = true;
          if (g.moved) set(g.v - dx * perPx);
        }}
        onPointerUp={(e) => {
          const g = drag.current;
          drag.current = null;
          setDragging(false);
          if (g && !g.moved) {
            const r = e.currentTarget.getBoundingClientRect();
            set(value + (e.clientX - (r.left + r.width / 2)) * unzoom() * perPx);
          }
          onRelease?.();
        }}
        onKeyDown={(e) => {
          if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
          e.preventDefault();
          set(value + (e.key === "ArrowRight" ? 1 : -1) * Math.max(step, max / (count - 1)));
          onRelease?.();
        }}>
        <div className="ed-ruler" style={{ width: span, ["--line" as string]: `${LINE}px`, transform: `translateX(${snap(mid - f * span)}px)` }}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={i / (count - 1) <= f + 1e-6 ? "ed-tick was" : "ed-tick"} style={{ left: i * GAP }} />
          ))}
          {named.map((m) => (
            <span key={m.at} className={m === named.find((x) => x.at === stage?.at) ? "ed-mark on" : "ed-mark"}
              style={{ left: `${(m.mid / Math.max(max, 1e-6)) * 100}%`, opacity: m.wide < 56 ? 0 : undefined }}>{m.name}</span>
          ))}
        </div>
        <span className="ed-needle" style={{ left: mid, width: LINE }} />
      </div>
    </div>
  );
}

/** Classification (top center, above the name): the owner's plant presets as thumbnails. Owner, 2026-12-09: "every
 *  flower preset I've saved goes straight to the player page". So the list is: the Builder's "My presets" (live from
 *  this browser, plus src/play/presets.json, which every save writes in dev so they reach the built site), then
 *  src/play/classification.json (the Builder's "→ Player classification"), the same name only once. With none of
 *  those, one preset per plant family. Picking one loads its form and style into the flower being edited. */
const hashOf = (t: string) => { let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
type ClassItem = { key: string; name: string; spec: PlantSpec };
const FAMILY_LIST = CLASSES.map((c) => ({ name: c.en, spec: c.preset }));
function useClassList(): ClassItem[] {
  const local = usePresets((st) => st.list);
  return useMemo(() => {
    const seen = new Set<string>();
    const all = [...local, ...(PUSHED_PRESETS as { name: string; spec: PlantSpec }[]), ...(CLASSIFICATION as { name: string; spec: PlantSpec }[])]
      .filter((f) => !seen.has(f.name) && seen.add(f.name));
    // the key carries a hash of the spec, so re-saving a preset under the same name bakes a new thumbnail
    // the big plants (palm, banana …, 2026-12-10) are always offered after the owner's presets
    const big = BIG_PLANTS.filter((f) => !seen.has(f.name));
    return [...(all.length ? all : FAMILY_LIST), ...big].map((f) => ({ key: `${f.name}:${hashOf(JSON.stringify(f.spec))}`, name: f.name, spec: f.spec }));
  }, [local]);
}
/** Lab recipes for Styling: built-in starters, then the owner's saved ones (live + src/play/recipes.json), once each. */
function useRecipes(): Recipe[] {
  const local = useLab((st) => st.recipes);
  return useMemo(() => {
    const seen = new Set<string>();
    const own = [...local, ...(PUSHED_RECIPES as Recipe[])].filter((r) => !seen.has(r.name) && seen.add(r.name));
    return [...STARTERS, ...own];
  }, [local]);
}
/** Marks a tile picture "ready" once it has loaded and been painted blurred, so the blur → real transition plays. */
function revealWhenLoaded(el: HTMLImageElement | null) {
  if (!el) return;
  const go = () => requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("ready")));
  if (el.complete && el.naturalWidth) go();
  else el.addEventListener("load", go, { once: true });
}

function Classification({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const list = useClassList();
  const { thumb, baker } = usePlantThumbs(list);
  // Hover (owner, 2026-12-09): a bubble with the flower's name pops up under the tile, and the flower turns slowly.
  // Both live outside the zoomed UI, placed at the tile's on-screen rectangle; scrolling the row or closing the
  // drawer lets go.
  const [hover, setHover] = useState<{ item: ClassItem; rect: DOMRect; live?: boolean } | null>(null);
  // the name bubble follows the pointer; it lives in the zoomed editor UI (.ed-ui) so it has the same size, font and
  // look (Flat / Glass / Gloss) as the other pills; `at` is in .ed-ui's own px
  const [bubble, setBubble] = useState<{ ui: HTMLElement; x: number; y: number } | null>(null);
  const follow = (e: React.PointerEvent) => {
    const ui = e.currentTarget.closest<HTMLElement>(".ed-ui");
    if (!ui) return;
    const r = ui.getBoundingClientRect(), z = ui.offsetWidth ? r.width / ui.offsetWidth : 1;
    setBubble({ ui, x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z });
  };
  useEffect(() => { if (!open) setHover(null); }, [open]);
  // Picking replaces the whole flower; Undo (under the tab) brings back what was there, until the flower is changed
  // again (owner, 2026-12-10).
  const [undo, setUndo] = useState<{ prev: PlantSpec; applied: PlantSpec } | null>(null);
  const current = usePlant((st) => st.spec);
  const canUndo = undo !== null && current === undo.applied;
  const pick = (f: ClassItem) => {
    setPicked(f.key);
    const prev = usePlant.getState().spec;
    const applied = withResponse({ ...f.spec, growth: prev.growth }); // the family's response comes with it
    usePlant.setState({ spec: applied });
    setUndo({ prev: undo && current === undo.applied ? undo.prev : prev, applied });
  };
  const doUndo = () => {
    if (!undo) return;
    usePlant.setState({ spec: undo.prev });
    setUndo(null);
    setPicked(null);
  };
  // A drawer across the top of the screen, above everything. The "Classification" tab hangs from it; clicking the
  // tab pulls the drawer up (only the tab stays) or back down.
  return (
    <div className={open ? "ed-drawer open" : "ed-drawer"}>
      <div className="ed-drawer-body" aria-hidden={!open}>
        <div className="ed-class-row" onScroll={() => setHover(null)}
          onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
          {list.map((f, k) => {
            const url = thumb(f.key);
            return (
              <button key={f.key} type="button" tabIndex={open ? 0 : -1} className={[picked === f.key ? "on" : "", hover?.live && hover.item.key === f.key ? "live" : ""].join(" ").trim()} aria-label={f.name} onClick={() => pick(f)}
                onPointerEnter={(e) => { if (url) setHover({ item: f, rect: e.currentTarget.getBoundingClientRect() }); follow(e); }}
                onPointerMove={follow}
                onPointerLeave={() => setHover((h) => (h?.item.key === f.key ? null : h))}
                style={{ "--k": k } as React.CSSProperties}>
                {url ? <img src={url} alt={f.name} ref={revealWhenLoaded} /> : <i />}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" className="ed-drawer-tab" aria-expanded={open} onClick={onToggle}>Classification</button>
      {canUndo && <button type="button" className="ed-undo" onClick={doUndo}>Undo</button>}
      {baker}
      {hover && <TileSpin key={hover.item.key} spec={hover.item.spec} rect={hover.rect}
        onReady={() => setHover((h) => (h && h.item.key === hover.item.key ? { ...h, live: true } : h))} />}
      {hover && bubble && createPortal(
        <div key={hover.item.key} className="ed-tile-name" role="tooltip" style={{ left: bubble.x, top: bubble.y }}>{hover.item.name}</div>,
        bubble.ui,
      )}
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
  const recipes = useRecipes();
  const randomStyle = () => {
    const all = recipes;
    applyRecipe(all[Math.floor(Math.random() * all.length)], sel, true);
  };
  const height = spec.parts.stem.shape.length;
  const k = useFrameScale();
  const [drawer, setDrawer] = useState(true);
    const [fine, setFine] = useState(false);
  const [moreLooks, setMoreLooks] = useState(false);
  return (
    <div className="pl-screen ed">
      <Canvas className="ed-canvas" camera={{ position: [0.9, height * 0.8 + 0.4, 1.7], fov: 40 }} dpr={[1, 2]} onPointerMissed={() => setSel("whole")}>
        <color attach="background" args={["#ffffff"]} />
        <StudioLights />
        <PartPickContext.Provider value={pick}>
          <EditorPlant />
          <PartFocus />
        </PartPickContext.Provider>
        <OrbitControls makeDefault target={[0, height * 0.6, 0]} enablePan={false} minDistance={0.25} maxDistance={9} />
        <FitBig spec={spec} />
        <ViewBridge />
      </Canvas>

      <div className={drawer ? "ed-ui drawer-open" : "ed-ui"} style={{ zoom: k, width: `${100 / k}vw`, height: `${100 / k}vh` }}>
      <div className="ed-tiles"><AxisTile /><DataTile spec={spec} /></div>
      <Classification open={drawer} onToggle={() => setDrawer(!drawer)} />
      <input className="ed-name" value={name} placeholder="Name your Flower" onChange={(e) => setName(e.target.value)} />
      <EditorNav save={() => usePlay.getState().saveEditing(name)} />

      <aside className="ed-panel left">
        <div className="ed-head">Plant Form</div>
        <Sec title="Parts">
          <div className="ed-grid four">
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
            {sel !== "whole" ? <PartForm part={sel} /> : <WholeForm spec={spec} />}
          </div>
        </Sec>
        {/* Form Randomizer in three strengths (owner, 2026-12-09): Mild keeps the family, Medium goes partway, Wild
            changes everything (plant/randomize.ts) */}
        <LockRow which="form" items={[["structure", "Structure"], ["stem", "Stem"], ["leaves", "Leaves"], ["flower", "Flower"]]} />
        <div className="ed-rand-row">
          {(["mild", "medium", "wild"] as const).map((lv) => (
            <button key={lv} type="button" className="ed-rand" onClick={() => usePlant.setState((st) => ({ spec: randomForm(st.spec, lv) }))}>
              {{ mild: "Mild", medium: "Medium", wild: "Wild" }[lv]}
            </button>
          ))}
        </div>
      </aside>

      <aside className="ed-panel right">
        <div className="ed-head">Styling</div>
        <div className="ed-body ed-style">
          <div className="ed-style-scroll">
          {/* Styling (owner, 2026-12-10; play/SimpleStyle.tsx): Looks (the recipes) to start, then Color and Surface
              for the whole plant or the picked part, and Rendering for every plant (RenderSwitch). The full
              settings wait under Advanced (a part only). */}
          <p className="ss-scope">Editing: <b>{sel === "whole" ? "Whole plant" : GRID_PARTS.find((t) => t.value === sel)?.label}</b></p>
          <section className="ss-mod">
            <h4>Looks</h4>
            <div className="ed-recipes">
              {(moreLooks ? recipes : recipes.slice(0, 6)).map((r, k) => <RecipeTile key={k} r={r} onClick={() => applyRecipe(r, sel)} />)}
            </div>
            {recipes.length > 6 && <button type="button" className="ss-ghost" onClick={() => setMoreLooks(!moreLooks)}>{moreLooks ? "Fewer looks" : `All looks (${recipes.length})`}</button>}
          </section>
          <SimpleStyle scope={sel} />
          <RenderSwitch />
          {sel !== "whole" && (
            <button type="button" className={fine ? "ed-fine on" : "ed-fine"} aria-expanded={fine} onClick={() => setFine(!fine)}>
              {fine ? "Hide advanced" : "Advanced"}
            </button>
          )}
          {sel !== "whole" && fine && <div className="pl-editor"><PartStyle part={sel} /></div>}
          {sel === "whole" && <p className="ed-style-note">Pick a part on the flower for its advanced settings.</p>}
          </div>
        </div>
        <LockRow which="style" items={[["color", "Color"], ["material", "Material"]]} />
        <button type="button" className="ed-rand" onClick={randomStyle}>Randomizer</button>
      </aside>

      <button type="button" className="ed-save" onClick={() => usePlay.getState().saveEditing(name)}>Save Your Preset</button>
      <Tip id="edit" text="Hover the flower: a part glows. Click to pick it. Shape it on the left, style it on the right. Name it, then save." />
      <LifeTimeline spec={spec} day={day} onDay={setDay} />
      </div>
    </div>
  );
}
