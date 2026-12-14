// Construct 造花 (player site, docs/GARDEN_UX.md §8): the row of the player's flowers, and the editor for one flower.
//   Row:    three flowers (previous · current · next), ◀ ▶, "+ 新花" from a family template, timeline = the middle
//           flower's life (sowing → death), "去种花 →" to the Botanical Garden.
//   Editor: the owner's Figma design (NewlyFormed, node 482:160), see the Editor section below. Click a part →
//           selected (PartPickContext in scene/Plant.tsx).
// The editor edits the builder store (usePlant): the flower is loaded into it and saved back (playStore).
import { LabLinks, LookSwitch, OWNER } from "./LookSwitch";
import { PullMenu } from "./PullMenu";
import { PanelFrame, reframe } from "./PanelFrame";
import { roomOf } from "./fit";
import { useLook } from "./look";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { OrbitControls } from "@react-three/drei";
import { PartPickContext, PlantView, type PartPick } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { BIG_PLANTS, CLASSES, bigCrown } from "../plant/taxonomy";
import { withResponse } from "../plant/response";
import { create } from "zustand";
import { PageBackground } from "./haze";
import { RenderSwitch } from "./RenderSwitch";
import SimpleStyle from "./SimpleStyle";
import { STAGES, cycleDays, stageOf, timingOf } from "../plant/growth";
import { randomizeLevel } from "../plant/randomize";
import { recolor, recolorLayer, recolorMaterial } from "../plant/recolor";
import { usePlant } from "../state/store";
import { PART_SECTIONS, PartForm, PartStyle } from "../ui/Panel";
import { Slider } from "../ui/controls";
import { STARTERS, randomLook, useLab, type Recipe } from "../lab/labStore";
import { usePlay, type Flower } from "./playStore";
import { Guide } from "./Guide";
import { AxisTile, ViewBridge } from "./AxisTile";
import { TileSpin, useLookPictures, usePlantThumbs } from "./Thumbs";
import CLASSIFICATION from "./classification.json";
import PUSHED_PRESETS from "./presets.json";
import PUSHED_RECIPES from "./recipes.json";
import { usePresets } from "../state/presets";
import { createPortal, flushSync } from "react-dom";
import { styledParts, styleShare } from "../garden/bloomStyle";
import { seedlingDays, shownSpec, useReveal } from "./reveal";
import { useGarden } from "../garden/gardenStore";

/** The plant on `day` of its life, or finished (null). */
function grownTo(spec: PlantSpec, day: number | null): PlantSpec {
  return day === null ? spec : { ...spec, growth: { ...spec.growth, on: true, day } };
}
const lifeOf = (spec: PlantSpec) => cycleDays(timingOf(spec.growth, shapesOf(spec)).timing);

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
/** A plant too tall or too wide for the view is drawn smaller, so all of it stays inside the frame (owner, 2026-12-13);
 *  the others keep their size. ROOM: what the frame leaves free above and below the ground and to the side, m. */
const ROOM = { top: 1.32, bottom: 0.4, side: 0.78 };
function InFrame({ children }: { children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null), inner = useRef<THREE.Group>(null), n = useRef(0);
  useFrame(({ size }) => {
    if (n.current++ % 12 || !g.current || !inner.current) return; // a plant is built in its own time: look again now and then
    const room = roomOf(inner.current);
    if (!room) return;
    const side = Math.min(ROOM.side, (2.35 / 2) * (size.width / size.height) * 0.85); // a phone is narrower
    g.current.scale.setScalar(Math.min(1, ROOM.top / Math.max(0.01, room.top), ROOM.bottom / Math.max(0.01, -room.bottom), side / Math.max(0.01, room.side)));
  });
  return <group ref={g}><group ref={inner}>{children}</group></group>;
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
  const haze = useLook() === "haze";
  const flowers = usePlay((s) => s.flowers);
  const current = usePlay((s) => s.current);
  const { setCurrent, edit, newFlower, go, removeFlower } = usePlay.getState();
  const day = null; // always the finished plant (owner, 2026-12-11: no preview timeline in Construct)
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
    <div className={haze ? "pl-screen framed" : "pl-screen"}>
      {haze && <PanelFrame />}
      <div className="pl-top">
        <span className="pl-pill on">Construct</span>
        <span className="pl-title">{mid ? mid.name : "No flowers yet"}</span>
        <button type="button" className="pl-pill go" disabled={!flowers.length} onClick={() => go("garden")}>Garden →</button>
      </div>
      <div className="pl-stage" onWheel={onWheel}>
        <Canvas camera={{ position: [0, 0.75, 3.4], fov: 38 }} dpr={[1, 2]} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ cursor: "grab", touchAction: "none" }}>
          <PageBackground kind="row" />
          <StudioLights />
          <RowDriver view={view} />
          {[...drawn].map((i) => {
            const f = flowers[i];
            return (
              <RowItem key={f.id} i={i} n={n} view={view}
                onClick={(e) => { e.stopPropagation(); if (e.delta > 4) return; i === current ? edit(f.id) : setCurrent(i); }}>
                <Spin spin={spin} active={i === current}><InFrame><RowPlant spec={f.spec} day={i === current ? day : null} /></InFrame></Spin>
              </RowItem>
            );
          })}
          <LookAt y={0.45} />
        </Canvas>
        <button type="button" className="pl-arrow left" aria-label="Previous flower" disabled={n < 2} onClick={() => setCurrent(wrap(current - 1))}>◀</button>
        <button type="button" className="pl-arrow right" aria-label="Next flower" disabled={n < 2} onClick={() => setCurrent(wrap(current + 1))}>▶</button>
        <div className="pl-row-actions">
          {mid && <button type="button" className="pl-pill pl-edit" onClick={() => edit(mid.id)}>✎ Edit {mid.name}</button>}
          <button type="button" className="pl-pill pl-new" onClick={() => { setAsking(null); setPicking(!picking); }}>+ New flower</button>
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
          <SpeciesPicker onPick={(i) => { setPicking(false); newFlower(i); }} />
        )}
        <Guide id="guide-construct" steps={[
          { at: ".pl-app .pl-stage canvas", side: "right", text: "These are your flowers. Drag the middle one to turn it." },
          { at: ".pl-arrow.right", side: "left", text: "Look through all of them here." },
          { at: ".pl-row-actions .pl-new", side: "top", text: "Start a new plant: pick a picture of a species." },
          { at: ".pl-row-actions .pl-edit", side: "top", text: "Open the middle flower to shape and color it." },
          { at: ".pl-top .go", side: "left", text: "Happy with them? Plant them in the garden and let them grow." },
        ]} />
      </div>
    </div>
  );
}

/** "+ New flower": a picture of each species, no names (owner, 2026-12-13). The name is there for screen readers only. */
function SpeciesPicker({ onPick }: { onPick: (i: number) => void }) {
  const items = useMemo(() => CLASSES.map((c) => ({ key: c.id, name: c.en, spec: c.preset })), []);
  const { thumb, baker } = usePlantThumbs(items);
  return (
    <div className="pl-float pl-templates pl-species" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
      {items.map((c, i) => {
        const url = thumb(c.key);
        return <button key={c.key} type="button" aria-label={c.name} onClick={() => onPick(i)}>{url ? <img src={url} alt="" ref={revealWhenLoaded} /> : <i />}</button>;
      })}
      {baker}
    </div>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────────────────────────────────────

type Pick = PartName | "whole";

/** Player names for the owner's saved Looks that were saved with only a number (owner, 2026-12-10: names should say
 *  how it looks). Display only: the Lab rewrites recipes.json from its own list on every save. */
const LOOK_NAME: Record<string, string> = { "1": "Pearl Chrome Scales", "4": "Retro Chrome Wood" };
const lookName = (r: Recipe) => LOOK_NAME[r.name] ?? r.name.replace(/^In · /, "");

/** Looks as pictures (shared with the garden): a ball of each one's real material (Thumbs.tsx). */
export function LookTiles({ recipes, className, onPick }: { recipes: Recipe[]; className: string; onPick: (r: Recipe) => void }) {
  const { pictures, baker } = useLookPictures(recipes);
  return (
    <div className={className}>
      {recipes.map((r, k) => (
        <button key={k} type="button" className="pl-recipe" onClick={() => onPick(r)} title={lookName(r)}>
          {pictures[k] ? <img src={pictures[k]} alt="" /> : <i />}
          <span>{lookName(r)}</span>
        </button>
      ))}
      {baker}
    </div>
  );
}

/** A Lab recipe → one part (or every part): color, material, mix. A recipe's motion is not applied: the player's
 *  Styling has no Motion (owner, 2026-12-10), so a Look never starts an animation the player can't turn off. */
/** keepStyle: the Styling Randomizer, which leaves the locked layers alone (a picked recipe sets everything). */
function applyRecipe(r: Recipe, target: Pick, keepStyle = false) {
  const parts = target === "whole" ? PART_SECTIONS.map((s) => s.part) : [target];
  const { setPart, spec } = usePlant.getState();
  const lock = keepStyle ? useLocks.getState().style : [];
  const keepColor = lock.includes("color"), keepMaterial = lock.includes("material");
  if (keepColor && keepMaterial) return;
  for (const part of parts) {
    const { color, material, mix, shape } = spec.parts[part];
    if (keepMaterial) {
      // Only the colors change, but all of them: also those of the pattern, of layer B and of the style itself
      const ramp = r.a.color.ramp, rampB = r.mix.color.ramp;
      setPart(part, "color", recolorLayer(color, ramp));
      if (color.by === "part") setPart(part, "shape", recolor(colorsOf(shape), ramp) as never); // Solid = the Form colors
      setPart(part, "material", recolorMaterial(material, ramp));
      setPart(part, "mix", { color: recolorLayer(mix.color, rampB), material: recolorMaterial(mix.material, rampB) });
      continue;
    }
    if (!keepColor) setPart(part, "color", r.a.color);
    // Color kept: the new material comes in the part's own colors
    const own = color.by === "part" ? Object.values(colorsOf(shape)) : color.ramp;
    const a = keepColor && own.length ? recolorMaterial(r.a.material, own) : r.a.material;
    const m = keepColor && own.length ? { ...r.mix, color: recolorLayer(r.mix.color, own), material: recolorMaterial(r.mix.material, own) } : r.mix;
    setPart(part, "material", { ...a, simple: undefined }); // a Look starts the simple choices afresh
    setPart(part, "mix", m);
  }
}
/** A part's Form colors (what "Solid" shows). */
const colorsOf = (shape: object) => Object.fromEntries(Object.entries(shape).filter(([, v]) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v))) as Record<string, string>;


// ─── Editor (Figma "NewlyFormed" 482:160) ─────────────────────────────────────────────────────────────────
// Top: XYZ tile, plant data tile (family + sun / water / wind), "Name your Flower", navigation + menu.
// Left "Plant Form": Randomizer, Parts (Whole · Leaves · Petals / Stem · Huaxin 花心 · Hualei 花蕾), Structure,
// Advanced (the picked part's shape sliders). Right "Styling": Randomizer (textures made up on the spot), recipes, the part's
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

/** A plant that doesn't fit what the editor's panels leave free (the middle, under Classification and the name) makes the
 *  camera back off along its own direction: when a flower is opened, and when the plant's size changes a lot (then it may
 *  also come closer). Measured from the plant as it is drawn (owner, 2026-12-13: "big flowers stay within the frame"). */
const FREE = { top: 0.21, bottom: 0.13, wide: 0.5 }; // shares of the window
function FitBig({ spec, plant }: { spec: PlantSpec; plant: React.RefObject<THREE.Group | null> }) {
  const { camera, controls } = useThree() as unknown as { camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3; update: () => void } | null };
  const s = spec.parts, h = s.stem.shape.length;
  // rough height of the whole plant: a crown's leaves rise above the trunk
  const seedling = useReveal((st) => st.seedling);
  const size = seedling ? 0.42 : Math.max(0.6, bigCrown(spec) ? h + s.leaves.shape.size * 0.75 : h);
  const last = useRef(size), look = useRef<{ always: boolean; n: number; seen: number } | null>({ always: seedling, n: 0, seen: 0 });
  useEffect(() => {
    const k = size / last.current;
    if (k < 1.35 && k > 1 / 1.35) return;
    last.current = size;
    look.current = { always: true, n: 0, seen: 0 };
  }, [size]);
  useFrame((st) => {
    const l = look.current;
    if (!l || !controls || !plant.current || ++l.n % 5) return;
    const room = roomOf(plant.current);
    if (!room) return;
    const tall = room.top - room.bottom;
    if (Math.abs(tall - l.seen) > 0.01) { l.seen = tall; return; } // still being built
    look.current = null;
    const view = Math.max(tall / (1 - FREE.top - FREE.bottom), (2 * room.side) / (FREE.wide * (st.size.width / st.size.height))); // height of the view it needs, m
    const far = view / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) + room.side * 0.5;
    const dir = camera.position.clone().sub(controls.target), was = dir.length();
    if (!l.always && far < was) return; // it fits: the first flower keeps its view
    controls.target.set(0, (room.top + room.bottom) / 2 + ((FREE.top - FREE.bottom) / 2) * view, 0);
    camera.position.copy(controls.target).addScaledVector(dir.normalize(), Math.min(8.8, far));
    controls.update();
  });
  return null;
}
/** The editor's plant. */
function EditorPlant() {
  const spec = usePlant((s) => s.spec);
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
  return <PlantView spec={staged} />;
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
 *  this flower, then goes), Don't save, Cancel. Since 2026-12-13 its entries are pulled out of the ☰ (PullMenu.tsx). */
type Leave = "construct" | "garden" | "gallery";
function EditorNav({ save }: { save: () => void }) {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<Leave | null>(null), haze = useLook() === "haze";
  const go = (to: Leave) => usePlay.setState({ editing: null, screen: to });
  const tips = () => { setAsk(null); usePlay.setState({ seen: {} }); };
  const leave = (to: Leave) => { setOpen(false); setAsk(to); };
  return (
    <div className={haze ? "pl-menu" : "ed-nav"}>
      <PullMenu bubbles={haze} open={open} onOpen={(o) => { if (o) setAsk(null); setOpen(o); }} extra={OWNER && <><LookSwitch className="ed-menu-look" /><LabLinks className="ed-menu-labs" /></>}>
        <button type="button" onClick={() => leave("construct")}>Back</button>
        <button type="button" onClick={() => leave("garden")}>Garden</button>
        <button type="button" onClick={() => leave("gallery")}>Gallery</button>
        <button type="button" title="Show tips again" onClick={() => { setOpen(false); tips(); }}>Tips</button>
      </PullMenu>
      {ask && (
        <div className="ed-ask" role="dialog" aria-label="Leave the editor">
          <p>{ask === "garden" ? "Go to the garden." : ask === "gallery" ? "Go to the Gallery." : "Back to Construct."} Save this flower first?</p>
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
// Haze: nothing is cut. What folds away gets softer the further it is, and fades out towards its lower end
// (owner, 2026-12-13: "the later, the blurrier; no crisp cut"). The white round it is the frame's (PanelFrame.tsx).
const SOFT_KF: Keyframe[] = [{ filter: "blur(10px)", opacity: 0, offset: 0 }, { opacity: 0, offset: 0.5 }, { opacity: 1, offset: 0.97 }, { filter: "blur(0px)", opacity: 1, offset: 1 }];
const EDGE_KF: Keyframe[] = [{ "--soft": "90px", offset: 0 }, { "--soft": "90px", offset: 0.8 }, { "--soft": "0px", offset: 1 }];
function Sec({ title, children, className = "" }: { title: string; children: React.ReactNode; className?: string }) {
  const [fold, setFold] = useState<Fold>("open"), haze = useLook() === "haze";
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
    f.dataset.full = `${Math.round(f.getBoundingClientRect().height)}`;
    const h = f.offsetHeight; // layout is open in both states; offsetHeight is in the zoomed UI's own px (the rect is not)
    const o: KeyframeAnimationOptions = { duration: opening ? FOLD.open : FOLD.close, easing: FOLD.easing, direction: opening ? "normal" : "reverse", fill: "both" };
    const list = [
      f.animate([{ maxHeight: "0px", offset: 0 }, { maxHeight: "0px", offset: 0.12 }, { maxHeight: `${h}px`, offset: 1 }], o),
      ...(haze ? [b.animate(SOFT_KF, o), f.animate(EDGE_KF, o)] : [b.animate(BODY_KF, o), ...[...b.children].map((c) => c.animate(CONTENT_KF, o))]),
    ];
    const prev = s.previousElementSibling;
    if (prev) list.push(prev.animate(NECK_KF, { ...o, pseudoElement: "::after" }));
    list.forEach((a) => { a.currentTime = opening ? at * FOLD.open : (1 - at) * FOLD.close; });
    anims.current = list;
    let live = true, frame = 0;
    const step = () => { reframe(); frame = requestAnimationFrame(step); }; // the white keeps up with the words
    step();
    list[0].finished.then(() => {
      if (!live) return;
      flushSync(() => setFold(opening ? "open" : "shut")); // first the resting state, then let go, or it shows open for a frame
      list.forEach((a) => a.cancel());
      delete f.dataset.full;
      reframe();
    }, () => {});
    return () => { live = false; cancelAnimationFrame(frame); };
  }, [fold]);
  const shut = fold === "shut" || fold === "closing";
  const toggle = () => setFold(shut ? "opening" : "closing");
  return (
    <section ref={sec} className={`ed-sec ${className} ${fold === "open" ? "" : fold}`}>
      <span className="ed-tab" role="button" tabIndex={0} aria-expanded={!shut} onClick={toggle} onMouseDown={(e) => e.preventDefault() /* no focus ring from the mouse */}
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
  const [sel, setSel] = useState<Pick>("whole");
  const spec = usePlant((s) => s.spec);
  const mode = spec.architecture.mode;
  const life = useMemo(() => lifeOf(spec), [spec.growth.auto, spec.growth.timing, spec.architecture, spec.parts]);
  const pick = useMemo<PartPick>(() => ({ selected: sel === "whole" ? null : sel, onPick: setSel }), [sel]);
  const recipes = useRecipes();
  // Styling Randomizer (owner, 2026-12-13): textures made up on the spot like the Lab's Random (labStore randomLook), never
  // a preset: a different texture on every part, or one texture on the whole plant; with a
  // part picked, also that part alone
  const randomStyle = (how: "parts" | "one" | "this") => {
    const draw = (part: PartName): Recipe => { const { mix, ...a } = randomLook(part); return { name: "Random", a, mix }; };
    if (how === "parts") for (const { part } of PART_SECTIONS) applyRecipe(draw(part), part, true);
    else applyRecipe(draw(how === "one" || sel === "whole" ? "petals" : sel), how === "one" ? "whole" : sel, true);
  };
  const height = spec.parts.stem.shape.length;
  const k = useFrameScale();
  const haze = useLook() === "haze";
  const plant = useRef<THREE.Group>(null);
  const [drawer, setDrawer] = useState(true);
    const [fine, setFine] = useState(false);
  const [rolled, setRolled] = useState({ form: "", style: "" }); // the Randomizer used last in each panel
  const [moreLooks, setMoreLooks] = useState(false);
  const shownLooks = useMemo(() => (moreLooks ? recipes : recipes.slice(0, 6)), [recipes, moreLooks]);
  return (
    <div className={haze ? "pl-screen ed whole" : "pl-screen ed"}>
      <Canvas className="ed-canvas" camera={{ position: [0.9, height * 0.8 + 0.4, 1.7], fov: 40 }} dpr={[1, 2]} onPointerMissed={() => setSel("whole")}>
        <PageBackground kind="edit" />
        <StudioLights />
        <PartPickContext.Provider value={pick}>
          <group ref={plant}><EditorPlant /></group>
        </PartPickContext.Provider>
        <OrbitControls makeDefault target={[0, height * 0.6, 0]} enablePan={false} minDistance={0.25} maxDistance={9} />
        <FitBig spec={spec} plant={plant} />
        <ViewBridge />
      </Canvas>

      {haze && <PanelFrame />}
      {/* the garden's menu as it is there, not zoomed with the rest (owner, 2026-12-13) */}
      {haze && <EditorNav save={() => usePlay.getState().saveEditing(name)} />}
      <div className={drawer ? "ed-ui drawer-open" : "ed-ui"} style={{ zoom: k, width: `${100 / k}vw`, height: `${100 / k}vh` }}>
      <div className="ed-tiles"><AxisTile /></div>
      <Classification open={drawer} onToggle={() => setDrawer(!drawer)} />
      <input className="ed-name" value={name} placeholder="Name your Flower" onChange={(e) => setName(e.target.value)} />
      {!haze && <EditorNav save={() => usePlay.getState().saveEditing(name)} />}

      <aside className="ed-panel left">
        <div className="ed-head">Plant Form</div>
        {/* Form Randomizer first (owner, 2026-12-13), in three strengths: Mild keeps the family, Medium goes partway, Wild
            changes everything (plant/randomize.ts) */}
        <Sec title="Randomizer">
          <div className="ed-rand-row">
            {(["mild", "medium", "wild"] as const).map((lv) => (
              <button key={lv} type="button" className={`ed-rand${rolled.form === lv ? " on" : ""}`} onClick={() => { setRolled((r) => ({ ...r, form: lv })); usePlant.setState((st) => ({ spec: randomForm(st.spec, lv) })); }}>
                {{ mild: "Mild", medium: "Medium", wild: "Wild" }[lv]}
              </button>
            ))}
          </div>
          <LockRow which="form" items={[["structure", "Structure"], ["stem", "Stem"], ["leaves", "Leaves"], ["flower", "Flower"]]} />
        </Sec>
        <Sec title="Parts" className="parts">
          <div className="ed-grid four">
            {GRID_PARTS.map((t) => (
              <button key={t.value} type="button" className={sel === t.value ? "on" : ""} onClick={() => setSel(t.value)}>{t.label}</button>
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
      </aside>

      <aside className="ed-panel right">
        <div className="ed-head">Styling</div>
        <div className="ed-body ed-style">
          <div className="ed-style-rand">
            <h4>Randomizer</h4>
            <div className="ed-rand-row">
              <button type="button" className={`ed-rand${rolled.style === "parts" ? " on" : ""}`} title="A different texture on every part" onClick={() => { setRolled((r) => ({ ...r, style: "parts" })); randomStyle("parts"); }}>Mix parts</button>
              <button type="button" className={`ed-rand${rolled.style === "one" ? " on" : ""}`} title="One texture on the whole plant" onClick={() => { setRolled((r) => ({ ...r, style: "one" })); randomStyle("one"); }}>Whole plant</button>
              {sel !== "whole" && <button type="button" className={`ed-rand${rolled.style === "this" ? " on" : ""}`} title="Only the picked part" onClick={() => { setRolled((r) => ({ ...r, style: "this" })); randomStyle("this"); }}>{GRID_PARTS.find((t) => t.value === sel)?.label}</button>}
            </div>
            <LockRow which="style" items={[["color", "Color"], ["material", "Material"]]} />
          </div>
          <div className="ed-style-scroll">
          {/* Styling (owner, 2026-12-10; play/SimpleStyle.tsx): Looks (the recipes) to start, then Color and Surface
              for the whole plant or the picked part, and Rendering for every plant (RenderSwitch). The full
              settings wait under Advanced (a part only). */}
          <p className="ss-scope">Editing: <b>{sel === "whole" ? "Whole plant" : GRID_PARTS.find((t) => t.value === sel)?.label}</b></p>
          <section className="ss-mod">
            <h4>Looks</h4>
            <LookTiles className="ed-recipes" recipes={shownLooks} onPick={(r) => applyRecipe(r, sel)} />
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
      </aside>

      <button type="button" className="ed-save" onClick={() => usePlay.getState().saveEditing(name)}>Save Your Preset</button>
      </div>
      <Guide id="guide-edit" steps={[
        { at: ".ed-panel.left .ed-sec.parts", side: "right", text: "Pick a part here, or click it on the flower." },
        { at: ".ed-panel.left .ed-sec.grow", side: "right", text: "Draw its shape: drag the sliders and watch it change." },
        { at: ".ed-panel.right .ed-recipes", side: "left", text: "Give it a look, then choose any color you like below." },
        { at: ".ed-panel.left .ed-rand-row", side: "right", text: "Out of ideas? Let these surprise you." },
        { at: ".ed-save", side: "top", text: "Name it at the top, then save it here." },
      ]} />
    </div>
  );
}
