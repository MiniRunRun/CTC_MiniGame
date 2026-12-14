// Botanical Garden 植物园 (player site, owner's sketch, docs/GARDEN_UX.md §8): the Digital Garden's world and store
// (src/garden/) with the player's layout on top:
//   top:    date · BOTANICAL GARDEN · time (real date and local time; the sun follows the real clock)
//   corners: XYZ view gizmo (top left, in the 3D view) · Global Control 天气 (top right: sun / irrigation / wind)
//   left:   Plant 种植 (the player's flowers → sow brush) · Select 选择 (pick a plant → inspector) · Clean 擦除 (erase brush)
//   right:  Species 物种 (edit a planted species: every plant of it updates; overwrite the flower or save as new) ·
//           Scene 场景 · Light 光影 · Time 时间 (Light and Time work, Scene is a placeholder)
//   bottom: timeline = garden days. Growth runs in real time; drag to skip ahead (or back).
import { isShrub, topiaryOf } from "../garden/topiary";
import { createContext, Fragment, type ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AxisTile, ViewBridge, ViewSwitch } from "./AxisTile";
import GardenView, { catchUp, gardenSettled, warmDraw, warming } from "../garden/GardenView";
import { held, useHold } from "./hold";
import { SceneReady } from "./SceneReady";
import { useShallow } from "zustand/react/shallow";
import { gardenPalette, growUntil, waterTakenMap, isAlive, isLitter, kindInfo, sproutChance, stressOf, WILT_FROM, MAX_PLANTS, plantRoom, MAX_PRUNES, needsInfo, useGarden, type BrushMode, type GardenPlant } from "../garden/gardenStore";
import { emptyField } from "../garden/envField";
import { CLASS_BY_ID } from "../plant/taxonomy";
import { Choice, ColorPicker, Slider, pct } from "../ui/controls";
import type { MaterialType, PartName, PlantSpec } from "../plant/spec";
import { STARTERS } from "../lab/labStore";
import { LookTiles } from "./Construct";
import { ColorField } from "./SimpleStyle";
import { enterGarden, leaveGarden, startGardenSave } from "./gardenSave";
import { ENV_DEFAULT } from "../plant/environment";
import { MOST_SCHOLARS } from "../garden/scholar";
import { FRAME_TYPES, PROP_TYPES, ROW_BUILD, isDrawn, SHAPE_PICKS, type ShapePick } from "../garden/props";
import { lookOf, SHAPE_MATS, type ShapeMat } from "../garden/shapeMaterials";
import { usePlay } from "./playStore";
import { useHaze } from "./haze";
import { startWalk, useWalk, WalkBar, WalkCamera } from "./Walk";
import { useLook } from "./look";
import { Tip } from "./Tip";
import { plantKey, usePlantThumbs } from "./Thumbs";
import { GardenBar } from "./GardenBar";
import { GardenDial } from "./GardenDial";
import { forgetRun, GrowBar, renewPicture, SaveButton, useGrowing } from "./GrowRun";
import { LabLinks, LookSwitch, OWNER } from "./LookSwitch";
import { isExample } from "./examples";
import { PullMenu } from "./PullMenu";
import { Guide, type GuideStep } from "./Guide";
import { PanelFrame, reframe } from "./PanelFrame";
import { RenderSwitch } from "./RenderSwitch";
import { rootsOf, spreadOf, SPREAD_WORDS } from "../plant/roots";


/** Date, place and time, in the older looks. */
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
      <b>Botanical Garden</b>
      <span>{two(now.getHours())}:{two(now.getMinutes())}</span>
    </div>
  );
}

/** The garden's tools in four groups by what the player wants (owner, 2026-12-13, docs/UI_ARCHITECTURE.md §8.2): what to
 *  plant, what the place is like, keeping it well, tidying up. One group is open at a time. */
type Tool = "seeds" | "grass" | "vines" | "path" | "ground" | "objects" | "sun" | "water" | "nutr" | "wind" | "thin" | "select" | "topiary" | "clean" | "erase";
type Group = "Plant" | "Build" | "Care" | "Arrange";
const GROUPS: [Group, [Tool, string][]][] = [
  ["Plant", [["seeds", "Seeds"], ["vines", "Vines"]]],
  ["Build", [["path", "Path"], ["ground", "Ground"], ["grass", "Grass"], ["objects", "Objects"]]],
  ["Care", [["sun", "Sun"], ["water", "Water"], ["nutr", "Feed"], ["wind", "Wind"], ["thin", "Thin"]]],
  ["Arrange", [["select", "Select"], ["topiary", "Topiary"], ["clean", "Clean"]]],
];
/** A panel's name. In Haze it stands in a bubble of its own on the panel, as wide as the word, like "Brush" on the dial on
 *  the other side (owner, 2026-12-14); so it also stays when the panel scrolls. Elsewhere it heads the panel. */
const DockTop = createContext<HTMLElement | null>(null);
function Title({ children }: { children: ReactNode }) {
  const top = useContext(DockTop), name = <h2>{children}</h2>;
  return top ? createPortal(name, top) : name;
}
/** Haze's bar (GardenBar.tsx; owner's layout sketch, 2026-12-13): Care · Plant · Build, and Clear: all of it or a part. Plant's Brush, Area and Row are the
 *  three ways of the one seeds tool. No Vines: a Brush stroke that starts on an object is a vine by itself. */
type Place = "care" | "plant" | "build" | "clear";
const BAR: { id: Place; title: string; tools: [string, string][] }[] = [
  { id: "care", title: "Care", tools: [["sun", "Sun"], ["water", "Water"], ["nutr", "Feed"], ["wind", "Wind"], ["thin", "Thin"], ["clean", "Clean"]] },
  { id: "plant", title: "Plant", tools: [["brush", "Brush"], ["area", "Area"], ["rows", "Row"]] },
  { id: "build", title: "Build", tools: [["path", "Path"], ["ground", "Ground"], ["grass", "Grass"], ["objects", "Objects"], ["topiary", "Topiary"], ["select", "Select"]] },
  { id: "clear", title: "Clear", tools: [["erase", "Brush"], ["c-plants", "Plants"], ["c-grass", "Grass"], ["c-ground", "Ground"], ["c-objects", "Objects"], ["c-all", "All"]] },
];
/** What Clear takes away at once (the Brush there clears where it is dragged); each asks "Sure?" first. */
type ClearWhat = "c-plants" | "c-grass" | "c-ground" | "c-objects" | "c-all";
const CLEAR_HINT: Record<ClearWhat, string> = {
  "c-plants": "Every plant and vine", "c-grass": "All the grass", "c-ground": "Paths, mounds, pebbles, and the sun, water, food and wind in the ground",
  "c-objects": "Every object and topiary, with the vines on them", "c-all": "Everything in the garden",
};
const GROUND = ["path", "height", "pebble", "sun", "water", "nutr", "chan", "wind"] as const;
function clearGarden(what: ClearWhat) {
  const g = useGarden.getState();
  if (what === "c-all") return useGarden.setState({ plants: [], kinds: {}, kindMeta: {}, selected: [], shapes: [], draft: [], props: [], vines: [], topiaries: [], selTopiary: null, selProp: null, selVine: null, field: { ...emptyField(), v: g.field.v + 1 }, day: g.day });
  if (what === "c-plants") useGarden.setState({ plants: [], kinds: {}, kindMeta: {}, selected: [], shapes: [], draft: [], vines: [], selVine: null });
  if (what === "c-grass") g.clearField("grass");
  if (what === "c-ground") GROUND.forEach((f) => g.clearField(f));
  if (what === "c-objects") useGarden.setState({ props: [], topiaries: [], selTopiary: null, selProp: null, selVine: null, vines: g.vines.filter((v) => v.host === undefined) });
}
/** Whether there is anything of it to clear, as a string of the ones that have nothing (one value for the store hook). */
const nothingOf = (s: ReturnType<typeof useGarden.getState>) => {
  const f = s.field, some = (a: Float32Array) => a.some((v) => Math.abs(v) > 0.01);
  const plants = s.plants.length + s.vines.length + s.shapes.length > 0, grass = some(f.grass), objects = s.props.length + s.topiaries.length > 0;
  const ground = [f.path, f.height, f.pebble, f.sun, f.water, f.nutr, f.chan, f.windX, f.windZ].some(some);
  return [!plants && "c-plants", !grass && "c-grass", !ground && "c-ground", !objects && "c-objects", !(plants || grass || ground || objects) && "c-all", !plants && "erase"].filter(Boolean) as string[];
};
const HOW: Record<string, string> = { brush: "Drag to sow", area: "Draw round a patch", rows: "Drag a rectangle" };
/** How each tool is used, when the pointer rests on it. */
const HINT: Record<Tool, string> = {
  seeds: "Drag to sow", grass: "Drag to paint", vines: "Drag on an object", path: "Drag to draw", ground: "Drag to shape", objects: "Click to place",
  sun: "Drag over plants", water: "Drag over plants", nutr: "Drag over plants", wind: "Drag its way", thin: "Drag over seedlings", select: "Drag over plants", topiary: "Click to place", clean: "Drag over remains", erase: "Drag over plants and vines to take them away",
};
/** Tools whose panel is tall: the dock may grow higher. */
const TALL: Tool[] = ["seeds", "grass", "vines", "ground", "objects", "topiary", "sun", "water", "nutr", "wind"];

/** A slider that Haze has on its dial (GardenDial.tsx) instead of in the panel. */
const DialSlider = (props: Parameters<typeof Slider>[0]) => (useLook() === "haze" ? null : <Slider {...props} />);

/** Place | Edit switch for the Shape and Vine tools. */
function ModeSwitch({ add, edit = "Edit" }: { add: string; edit?: string }) {
  const editing = useGarden((s) => s.editing);
  return (
    <div className="pl-shape-row">
      <button type="button" className={editing ? "" : "on"} onClick={() => useGarden.setState({ editing: false, selVine: null })}>{add}</button>
      <button type="button" className={editing ? "on" : ""} onClick={() => useGarden.setState({ editing: true })}>{edit}</button>
    </div>
  );
}

/** Shapes for vines (owner, 2026-12-09): Place puts the chosen shape where you click (on the ground or stacked on a
 *  shape); Edit picks one to move (drag it), resize, raise, turn or delete. Vines on it regrow when it settles. */
/** What each element does to the plants around it (phase 2, shapeEffects.ts); seen with the Sun, Water and Wind tools. */
const SHAPE_EFFECT: Record<ShapePick, string> = {
  rock: "Warms the sunny side, keeps the soil at its foot moist, gives shade and shelter behind.",
  pebble: "Keeps the soil moist.",
  mound: "The top gets drier and windier, the foot wetter. The sunny slope is warmer.",
  wall: "Gives shade and blocks wind.",
  pillar: "Gives a little shade and shelter.",
  arch: "Gives a little shade and shelter.",
  frame: "Gives a little shade and shelter.",
  draw: "Gives a little shade and shelter.",
};

/** What a material adds to a shape's effect on the plants round it (shapeEffects.ts). */
const MAT_EFFECT: Partial<Record<ShapeMat, string>> = { // none: it changes only the look
  stone: "Stone warms the sunny side and keeps its foot moist.",
  bronze: "Bronze adds sun on its sunny side.",
  frosted: "Frosted lets light through and blocks wind.",
  coral: "Coral keeps the soil around it moist.",
  terrazzo: "Terrazzo takes its colors from your flowers.",
};

/** Echo (2026-12-12): a shape takes its colour from one flower in the garden (muted by its material), so shapes
 *  answer the flowers instead of adding colours of their own. A swatch per flower planted, most planted first. */
function EchoRow({ value, onPick }: { value: string | null; onPick: (e: { tint: string; name: string } | null) => void }) {
  const palette = useGarden(gardenPalette);
  const names = useGarden((s) => s.kindMeta);
  const list = palette ? palette.split(",").slice(0, 10).map((e) => { const [k, tint] = e.split("="); return { k, tint, name: names[k]?.name ?? k }; }) : [];
  return (
    <>
      <p className="pl-note">{list.length ? "Color from a flower" : "Color from a flower: plant some first"}</p>
      <div className="pl-grass-colors">
        <button type="button" className={value === null ? "on" : ""} title="None" onClick={() => onPick(null)} style={{ background: "#f3f0ea" }} />
        {list.map((f) => (
          <button key={f.k} type="button" title={f.name} className={value === f.name ? "on" : ""} style={{ background: f.tint }} onClick={() => onPick({ tint: f.tint, name: f.name })} />
        ))}
      </div>
    </>
  );
}

/** One material system for every shape (owner, 2026-12-12): the six looks, for new shapes or the picked one. */
function MaterialRow({ value, onPick }: { value: ShapeMat; onPick: (m: ShapeMat) => void }) {
  return (
    <>
      <p className="pl-note">Material</p>
      <div className="pl-shape-types">
        {SHAPE_MATS.map((m) => (
          <button key={m.id} type="button" className={value === m.id ? "on" : ""} onClick={() => onPick(m.id)}>{m.label}</button>
        ))}
      </div>
    </>
  );
}

/** Shape tool, phase 1 (owner, 2026-12-12): garden elements. Ground: Rock (one, or a Group of three), Pebble (a
 *  brush). Built: Wall, Pillar, Arch, Frame (Grid or Tower). Draw (a tube along the stroke) is first. Brush Plant over them to grow vines. */
/** Build → Objects: rocks, walls, pillars, arches and frames, placed or (Edit) moved and changed. */
function ObjectsPanel() {
  const type = useGarden((s) => s.propType);
  const size = useGarden((s) => s.propSize);
  const thick = useGarden((s) => s.tubeThick);
  const rise = useGarden((s) => s.tubeRise);
  const rockThick = useGarden((s) => s.rockThick), scholars = useGarden((s) => s.props.filter((p) => p.type === "scholar").length);
  const editing = useGarden((s) => s.editing);
  const group = useGarden((s) => s.rockGroup);
  const propMat = useGarden((s) => s.propMat);
  const propEcho = useGarden((s) => s.propEcho);
  const sel = useGarden((s) => s.props.find((p) => p.id === s.selProp));
  const g = useGarden.getState();
  const isFrame = type === "grid" || type === "tower";
  const pick: ShapePick = type === "scholar" ? "rock" : type === "tube" ? "draw" : isFrame ? "frame" : (SHAPE_PICKS.some((p) => p.id === type) ? type : "rock") as ShapePick;
  const picks = (
    <div className="pl-shape-types">
      {SHAPE_PICKS.filter((t) => t.id !== "pebble" && t.id !== "mound").map((t) => (
        <button key={t.id} type="button" className={pick === t.id ? "on" : ""}
          onClick={() => useGarden.setState({ propType: t.id === "draw" ? "tube" : t.id === "frame" ? (isFrame ? type : "grid") : t.id as typeof type })}>{t.label}</button>
      ))}
    </div>
  );
  return (
    <div className="pl-float pl-shape">
      <Title>Objects</Title>
      <ModeSwitch add="Place" />
      {!editing && (
        <>
          {picks}
          {pick === "frame" && (
            <div className="pl-shape-row">
              {FRAME_TYPES.map((t) => (
                <button key={t.id} type="button" className={type === t.id ? "on" : ""} onClick={() => useGarden.setState({ propType: t.id })}>{t.label}</button>
              ))}
            </div>
          )}
          {pick === "rock" && (
            <div className="pl-shape-row">
              <button type="button" className={type === "rock" && !group ? "on" : ""} onClick={() => useGarden.setState({ propType: "rock", rockGroup: false })}>One</button>
              <button type="button" className={type === "rock" && group ? "on" : ""} onClick={() => useGarden.setState({ propType: "rock", rockGroup: true })}>Group of 3</button>
              <button type="button" className={type === "scholar" ? "on" : ""} title="Draw a scholar's rock" onClick={() => useGarden.setState({ propType: "scholar" })}>Draw</button>
            </div>
          )}
          <p>{type === "tube"
            ? "Drag from the ground or an object to draw. Hold Shift to stay on the surface."
            : type === "scholar" ? `Drag up from the ground to draw a rock. ${scholars} / ${MOST_SCHOLARS}`
            : pick === "rock" ? "Click the ground to place."
            : type === "wall" ? "Click to place one, or drag to draw a longer wall. Plant on it to grow vines."
            : ROW_BUILD[type] ? "Click to place one, or drag to build a row. Plant on it to grow vines."
            : "Click the ground or an object to place. Plant on it to grow vines."}</p>
          <p className="pl-note">{SHAPE_EFFECT[pick]}</p>
          <MaterialRow value={lookOf(propMat ?? undefined, type)} onPick={(m) => useGarden.setState({ propMat: m })} />
          {MAT_EFFECT[lookOf(propMat ?? undefined, type)] && <p className="pl-note">{MAT_EFFECT[lookOf(propMat ?? undefined, type)]}</p>}
          {lookOf(propMat ?? undefined, type) !== "terrazzo" && <EchoRow value={propEcho?.name ?? null} onPick={(e) => useGarden.setState({ propEcho: e })} />}
          {type === "tube" ? (
            <>
              <DialSlider label="Thickness" value={thick} min={0.01} max={0.2} step={0.005} onChange={(tubeThick) => useGarden.setState({ tubeThick })} format={(v) => `${Math.round(v * 200)} cm`} />
              <DialSlider label="Rise" value={rise} min={0} max={2} step={0.05} onChange={(tubeRise) => useGarden.setState({ tubeRise })} format={(v) => `${v.toFixed(2)} m`} />
            </>
          ) : type === "scholar" ? (
            <DialSlider label="Thickness" value={rockThick} min={0.08} max={0.4} step={0.01} onChange={(rockThick) => useGarden.setState({ rockThick })} format={(v) => `${Math.round(v * 200)} cm`} />
          ) : (
            <DialSlider label="Size" value={size} min={0.3} max={2.5} step={0.05} onChange={(propSize) => useGarden.setState({ propSize })} format={(v) => `${v.toFixed(2)} m`} />
          )}
        </>
      )}
      {editing && !sel && <p>Click an object to pick it, then drag to move it.</p>}
      {editing && sel && (
        <>
          <p>{sel.type === "tube" ? "Drawn tube" : PROP_TYPES.find((t) => t.id === sel.type)?.label}: drag it to move.</p>
          <DialSlider label={isDrawn(sel.type) ? "Scale" : "Size"} value={sel.size} min={0.3} max={2.5} step={0.05} onChange={(size) => g.updateProp(sel.id, { size })} format={(v) => (isDrawn(sel.type) ? `${Math.round(v * 100)}%` : `${v.toFixed(2)} m`)} />
          {sel.type === "tube" && <Slider label="Thickness" value={sel.thick ?? 0.05} min={0.01} max={0.2} step={0.005} onChange={(t) => g.updateProp(sel.id, { thick: t })} format={(v) => `${Math.round(v * 200 * sel.size)} cm`} />}
          <Slider label="Height" value={sel.y} min={0} max={3} step={0.05} onChange={(y) => g.updateProp(sel.id, { y })} format={(v) => `${v.toFixed(2)} m`} />
          <MaterialRow value={lookOf(sel.mat, sel.type)} onPick={(mat) => g.updateProp(sel.id, { mat })} />
          {lookOf(sel.mat, sel.type) !== "terrazzo" && <EchoRow value={sel.echo ?? null} onPick={(e) => g.updateProp(sel.id, { tint: e?.tint, echo: e?.name })} />}
          <DialSlider label="Turn" value={Math.round(((sel.rot * 180) / Math.PI + 360) % 360)} min={0} max={360} step={5} onChange={(d) => g.updateProp(sel.id, { rot: (d * Math.PI) / 180 })} format={(v) => `${v}°`} />
          <div className="pl-shape-row">
            <button type="button" onClick={() => g.removeProp(sel.id)}>Delete shape</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Build → Ground: the ground itself, raised into mounds or covered in pebbles. */
function GroundPanel() {
  const brush = useGarden((s) => s.brush);
  const color = useGarden((s) => s.pebbleColor);
  const g = useGarden.getState();
  const picks = (
    <div className="pl-shape-row">
      <button type="button" className={brush.mode === "mound" ? "on" : ""} onClick={() => g.setBrush({ mode: "mound" })}>Mound</button>
      <button type="button" className={brush.mode === "pebble" ? "on" : ""} onClick={() => g.setBrush({ mode: "pebble" })}>Pebble</button>
    </div>
  );
  if (brush.mode === "mound") {
    const raise = (brush.sign ?? 1) > 0;
    return (
      <div className="pl-float pl-shape">
        <Title>Ground</Title>
        {picks}
        <div className="pl-shape-row">
          <button type="button" className={raise ? "on" : ""} onClick={() => g.setBrush({ sign: 1 })}>Raise</button>
          <button type="button" className={!raise ? "on" : ""} onClick={() => g.setBrush({ sign: -1 })}>Lower</button>
        </div>
        <p>{raise ? "Drag to raise the ground." : "Drag to lower the ground."}</p>
        <p className="pl-note">{SHAPE_EFFECT.mound}</p>
        {raise && <DialSlider label="Height" value={brush.moundHeight ?? 0.4} min={0.05} max={1.2} step={0.05} onChange={(moundHeight) => g.setBrush({ moundHeight })} format={(v) => `${v.toFixed(2)} m`} />}
        <DialSlider label="Size" value={brush.radius} min={0.3} max={2.5} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
        <div className="pl-shape-row pl-wrap">
          <button type="button" onClick={() => g.clearField("height")}>Flatten all</button>
        </div>
      </div>
    );
  }
  return (
    <div className="pl-float pl-shape">
      <Title>Ground</Title>
      {picks}
      <p>Drag to lay pebbles. Nothing grows where they are dense. Density 0 removes them.</p>
      <p className="pl-note">{SHAPE_EFFECT.pebble}</p>
      <DialSlider label="Density" value={brush.grassDensity ?? 0.7} min={0} max={1} step={0.05} onChange={(grassDensity) => g.setBrush({ grassDensity })} format={pct} />
      <DialSlider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <ColorField label="Color" value={color} onChange={(pebbleColor) => useGarden.setState({ pebbleColor })} />
      <div className="pl-shape-row pl-wrap">
        <button type="button" title="Give all the pebbles this color" onClick={() => g.recolorPebbles()}>Color all</button>
        <button type="button" onClick={() => g.clearField("pebble")}>Clear pebbles</button>
      </div>
    </div>
  );
}

/** Vines, part of the Plant tool (owner, 2026-12-09; merged into Plant 2026-12-10): with the Plant brush, a stroke that
 *  starts on a shape grows the chosen flower along it as a vine (the brush sits on the shape's surface). Edit vines =
 *  click a vine to pick it, then change its settings, regrow it, swap its flower or delete it. Clean erases vines
 *  under the brush too. Shown once the garden has shapes or vines. */
function VinePanel() {
  const draw = useGarden((s) => s.vineOptions);
  const seedName = useGarden((s) => s.seedName);
  const editing = useGarden((s) => s.editing);
  const sel = useGarden((s) => s.vines.find((v) => v.id === s.selVine));
  const g = useGarden.getState();
  const o = editing && sel ? sel.options : draw;
  const set = (patch: Partial<typeof o>) => {
    if (editing && sel) g.updateVine(sel.id, { options: { ...sel.options, ...patch } });
    else useGarden.setState((s) => ({ vineOptions: { ...s.vineOptions, ...patch } }));
  };
  return (
    <div className="pl-float pl-shape">
      <ModeSwitch add="Plant" edit="Edit vines" />
      {!editing && <p>Drag on an object to grow {seedName} on it as a vine.</p>}
      {editing && !sel && <p>Click a vine to pick it.</p>}
      {(!editing || sel) && (
        <>
          <Slider label="Branches" value={o.branches} min={0} max={12} step={1} onChange={(branches) => set({ branches })} />
          <Slider label="Branch length" value={o.length} min={0.1} max={1.2} step={0.05} onChange={(length) => set({ length })} format={(v) => `${v.toFixed(2)} m`} />
          <Slider label="Wildness" value={o.wild} min={0} max={1} step={0.05} onChange={(wild) => set({ wild })} format={pct} />
          <Slider label="Leaves" value={o.leaves} min={4} max={40} step={1} onChange={(leaves) => set({ leaves })} format={(v) => `${v} / m`} />
          <Slider label="Flowers" value={o.flowers} min={0} max={1} step={0.05} onChange={(flowers) => set({ flowers })} format={pct} />
        </>
      )}
      {editing && sel && (
        <div className="pl-shape-row pl-wrap">
          <button type="button" onClick={() => g.updateVine(sel.id, { seed: Math.floor(Math.random() * 1e9) })}>Regrow</button>
          <button type="button" disabled={isExample(g.seed)} onClick={() => g.updateVine(sel.id, { spec: useGarden.getState().seed })}>Use {seedName}</button>
          <button type="button" onClick={() => g.removeVine(sel.id)}>Delete vine</button>
        </div>
      )}
    </div>
  );
}

/** Ground cover 地被 (owner, 2026-12-12), part of the Plant tool: paint grass where you want it (the ground is white
 *  until you do). Density (0 rubs it out), Height and Color; each patch keeps its color until it is painted over. It answers the ground's sun, water and
 *  wind (garden/Grass.tsx) but has no life cycle and doesn't spread. Nothing grows on paths. */
function GrassPanel() {
  const brush = useGarden((s) => s.brush);
  const color = useGarden((s) => s.grassColor);
  const g = useGarden.getState();
  return (
    <div className="pl-float pl-shape">
      <Title>Grass</Title>
      <p>Drag to paint grass. Paint over it to change its color. Density 0 removes it. Sun, water and wind change how it grows.</p>
      <DialSlider label="Density" value={brush.grassDensity ?? 0.6} min={0} max={1} step={0.05} onChange={(grassDensity) => g.setBrush({ grassDensity })} format={pct} />
      <Slider label="Height" value={brush.grassHeight ?? 0.12} min={0.03} max={1.2} step={0.01} onChange={(grassHeight) => g.setBrush({ grassHeight })} format={(v) => `${Math.round(v * 100)} cm`} />
      <DialSlider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <ColorField label="Color" value={color} onChange={(grassColor) => useGarden.setState({ grassColor })} />
      <div className="pl-shape-row pl-wrap">
        <button type="button" title="Give all the grass this color" onClick={() => g.recolorGrass()}>Color all</button>
        <button type="button" onClick={() => g.clearField("grass")}>Clear grass</button>
      </div>
    </div>
  );
}

/** Sun / Water brushes (owner, 2026-12-09, idea 1): paint where it is sunnier or shadier, wetter or drier. Plants there
 *  grow lush or sparse, tall or short (plant/environment.ts lookOf); the painted field shows on the ground. */
function EnvBrushPanel({ which }: { which: "sun" | "water" | "nutr" }) {
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  const sign = brush.sign ?? 1;
  const chan = brush.mode === "irrigate";
  const t = {
    sun: { title: "Sun brush", hint: "Drag over plants. More sun: more, bigger and brighter flowers. Shade: less sun. Grey ground is shaded by tall plants.", words: ["More sun", "Shade"], clear: "sun" },
    water: { title: "Water brush", hint: "Drag over plants. Wetter: bigger plants with more leaves and buds. Drier: less water. Channel: leads water along your line.", words: ["Wetter", "Drier"], clear: "water" },
    // Nutrients (Ecosystem design §3 / §7 Fertilize, 2026-12-10)
    nutr: { title: "Feed", hint: "Drag over plants. Fertilize: more and bigger flowers. Plants use the food up; withered plants left on the ground give some back.", words: ["Fertilize", "Deplete"], clear: "soil" },
  }[which];
  return (
    <div className="pl-float pl-shape">
      <Title>{t.title}</Title>
      <p>{t.hint}</p>
      <div className="pl-shape-row pl-wrap">
        <button type="button" className={sign > 0 && !chan ? "on" : ""} onClick={() => g.setBrush({ sign: 1, mode: which })}>{t.words[0]}</button>
        <button type="button" className={sign < 0 && !chan ? "on" : ""} onClick={() => g.setBrush({ sign: -1, mode: which })}>{t.words[1]}</button>
        {/* Irrigate (Ecosystem design §7): draw channels that guide the water; Rub out takes them away */}
        {which === "water" && <button type="button" className={chan && sign > 0 ? "on" : ""} onClick={() => g.setBrush({ sign: 1, mode: "irrigate" })}>Channel</button>}
        {which === "water" && chan && <button type="button" className={sign < 0 ? "on" : ""} onClick={() => g.setBrush({ sign: -1, mode: "irrigate" })}>Rub out</button>}
      </div>
      <DialSlider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <DialSlider label="Strength" value={brush.strength ?? 0.5} min={0.05} max={1} step={0.05} onChange={(strength) => g.setBrush({ strength })} format={pct} />
      <div className="pl-shape-row pl-wrap">
        <button type="button" onClick={() => g.clearField(which)}>Clear {t.clear}</button>
        {which === "water" && <button type="button" onClick={() => g.clearField("chan")}>Clear channels</button>}
      </div>
    </div>
  );
}

/** Path 小路 (owner, 2026-12-11): draw the garden's paths and open space freehand. Nothing is sown or grows on a
 *  path (plants there are cleared), and plants beside it lean away. The ground stays white: a path is the gap
 *  between the plants; it shows faintly only while Path or Plant is in hand. */
function PathPanel() {
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  const erase = (brush.sign ?? 1) < 0;
  return (
    <div className="pl-float pl-shape">
      <Title>Path</Title>
      <p>Drag to draw a path. Nothing grows on it.</p>
      <div className="pl-shape-row pl-wrap">
        <button type="button" className={!erase ? "on" : ""} onClick={() => g.setBrush({ sign: 1 })}>Draw</button>
        <button type="button" className={erase ? "on" : ""} onClick={() => g.setBrush({ sign: -1 })}>Erase</button>
      </div>
      <DialSlider label="Width" value={brush.radius * 2} min={0.2} max={3} step={0.05} onChange={(w) => g.setBrush({ radius: w / 2 })} format={(v) => `${v.toFixed(2)} m`} />
      <div className="pl-shape-row pl-wrap">
        <button type="button" onClick={() => g.clearField("path")}>Clear paths</button>
      </div>
    </div>
  );
}

/** Wind Brush (owner, 2026-12-10): drag over the ground and the wind follows the stroke there; plants lean and sway
 *  that way (the thin, flexible ones most: plant/response.ts). Calm combs it out. Arrows show the wind while the
 *  brush is in hand (FieldOverlay). */
function WindBrushPanel() {
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  const sign = brush.sign ?? 1;
  return (
    <div className="pl-float pl-shape">
      <Title>Wind brush</Title>
      <p>Drag over plants to bend them that way. Repeat it and they stay bent. Seeds fly further with the wind.</p>
      <div className="pl-shape-row">
        <button type="button" className={sign > 0 ? "on" : ""} onClick={() => g.setBrush({ sign: 1 })}>Blow</button>
        <button type="button" className={sign < 0 ? "on" : ""} onClick={() => g.setBrush({ sign: -1 })}>Calm</button>
      </div>
      <DialSlider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      {sign > 0 && <DialSlider label="Strength" value={brush.strength ?? 0.5} min={0.05} max={1} step={0.05} onChange={(strength) => g.setBrush({ strength })} format={pct} />}
      <div className="pl-shape-row">
        <button type="button" onClick={() => g.clearField("wind")}>Clear wind</button>
      </div>
    </div>
  );
}

/** Show / hide the shapes placed for vines (owner, 2026-12-10: "hide the shapes I drew"): the vines stay, as if
 *  growing on nothing; the Shape tool still shows them while in hand. Only there when the garden has shapes. */
function ShapesToggle() {
  const has = useGarden((s) => s.props.length > 0);
  const hide = useGarden((s) => s.hideShapes);
  if (!has) return null;
  return (
    <div className="pl-view" role="group" aria-label="Shapes">
      <button type="button" className={hide ? "" : "on"} aria-pressed={!hide} onClick={() => useGarden.setState({ hideShapes: false })}
        title="Show the shapes the vines grow on">Shapes</button>
      <button type="button" className={hide ? "on" : ""} aria-pressed={hide} onClick={() => useGarden.setState({ hideShapes: true })}
        title="Hide the shapes: only the vines show">Hidden</button>
    </div>
  );
}

/** Clear all 清空 (owner, 2026-12-09): removes every plant from the player's garden. No pop-up (the owner doesn't
 *  want window.confirm): the first click asks "Sure?" on the button itself, a second click within 3 s clears. */
function ClearAllButton() {
  const count = useGarden((s) => s.plants.length);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = window.setTimeout(() => setAsking(false), 3000);
    return () => window.clearTimeout(t);
  }, [asking]);
  const click = () => {
    if (!asking) { setAsking(true); return; }
    clearGarden("c-all");
    setAsking(false);
  };
  return (
    <button type="button" className={asking ? "pl-clear-all asking" : "pl-clear-all"} disabled={!count} onClick={click}
      title="Remove every plant from the garden 清除花园里所有的植物">
      {asking ? "Sure?" : "Clear all"}
    </button>
  );
}
const TOOL_BRUSH: Record<Tool, BrushMode> = { seeds: "sow", grass: "grass", vines: "sow", path: "path", ground: "mound", objects: "prop", sun: "sun", water: "water", nutr: "nutr", wind: "wind", thin: "thin", select: "select", topiary: "topiary", clean: "clean", erase: "erase" };

/** The flower in hand is an example, not the player's own: it can't be planted (examples.ts). */
const useExampleInHand = () => isExample(useGarden((s) => s.seed));

/** Your plants (owner, 2026-12-09): a drawer like the editor's Classification, pulled up from just above the timeline
 *  by its tab. It holds a thumbnail of each of the player's flowers; clicking one puts it in hand and picks the Plant
 *  tool, so the next drag sows it. ✎ edits a flower, the last tile makes a new one. */
function YourPlants({ open, onToggle, onPick }: { open: boolean; onToggle?: () => void; onPick: () => void }) {
  const flowers = usePlay((s) => s.flowers);
  const seedId = useGarden((s) => s.seedId);
  const mixList = useGarden((s) => s.mix);
  const mixIds = useMemo(() => mixList.map((m) => m.id), [mixList]);
  const items = useMemo(() => flowers.map((f) => ({ key: plantKey(f), name: f.name, spec: f.spec, f })), [flowers]);
  const { thumb, baker } = usePlantThumbs(items);
  // something in hand on arrival: the first flower
  useEffect(() => {
    const f = flowers.find((x) => !isExample(x.spec)) ?? flowers[0];
    if (!useGarden.getState().seedId && f) useGarden.getState().setSeed(f.spec, f.name, f.id);
  }, [flowers]);
  // without onToggle: Haze's strip along the top, always there
  return (
    <div className={!onToggle ? "pl-strip" : open ? "pl-plants open" : "pl-plants"}>
      <div className="pl-plants-body" aria-hidden={!open}>
        <div className="ed-class-row" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
          {items.map(({ key, f }) => {
            const url = thumb(key);
            return (
              <span key={f.id} className={seedId === f.id ? "pl-plant on" : mixIds.includes(f.id) ? "pl-plant on mixed" : "pl-plant"} data-example={isExample(f.spec) || undefined}>
                <button type="button" tabIndex={open ? 0 : -1} title={isExample(f.spec) ? `${f.name}: a preset` : `${f.name} (Shift-click to mix)`}
                  onClick={(e) => {
                    // Shift: add to / take from the mix sown with the flower in hand (Cottage planting)
                    if (e.shiftKey && useGarden.getState().seedId && !isExample(f.spec) && !isExample(useGarden.getState().seed)) useGarden.getState().toggleMix(f.spec, f.name, f.id);
                    else useGarden.getState().setSeed(f.spec, f.name, f.id);
                    onPick();
                  }}>
                  {url ? <img src={url} alt={f.name} /> : <i />}
                </button>
                <button type="button" className="edit" tabIndex={open ? 0 : -1} title={`Edit ${f.name}`} onClick={() => usePlay.getState().edit(f.id)}>✎</button>
              </span>
            );
          })}
          <button type="button" className="pl-plant-new" tabIndex={open ? 0 : -1} title="New flower" onClick={() => usePlay.getState().go("construct")}>+</button>
        </div>
      </div>
      {onToggle && <button type="button" className="pl-plants-tab" aria-expanded={open} onClick={onToggle}>Your plants</button>}
      {baker}
    </div>
  );
}

/** Brush panel (bottom right, owner 2026-12-09, after a paint app's brush box): a preview of the brush (its circle to
 *  scale, the seeds of one dab as dots) beside Size and Seeds, each with its value and a reset. Shown while a brush
 *  tool (Plant, Clean) is picked; Clean has no seeds, so that row is greyed out. */
const BRUSH_DEFAULT = { radius: 0.5, density: 6, spread: 1 };
const R_MIN = 0.15, R_MAX = 2;
function BrushPanel({ sow }: { sow: boolean }) {
  const brush = useGarden((s) => s.brush);
  const water = useGarden((s) => s.env.water);
  const setBrush = useGarden((s) => s.setBrush), example = useExampleInHand();
  const mix = useGarden((s) => s.mix.length);
  const planning = sow && (brush.how ?? "brush") !== "brush"; // Area / Rows
  const r = 14 + ((brush.radius - R_MIN) / (R_MAX - R_MIN)) * 30; // preview circle, px in a 96 px box
  const dots = sow ? Array.from({ length: brush.density }, (_, i) => {
    const a = i * 2.39996, d = r * 0.75 * Math.sqrt((i + 0.5) / brush.density); // golden-angle spread
    return [48 + Math.cos(a) * d, 48 + Math.sin(a) * d];
  }) : [];
  const haze = useLook() === "haze"; // there the bar and the dial have the rest
  const seedName = useGarden((s) => s.seedName);
  const canVine = useGarden((s) => s.props.length > 0);
  const row = (label: string, value: number, min: number, max: number, step: number, text: string, key: "radius" | "density" | "spread", off = false) => (
    <div className={off ? "pl-brush-row off" : "pl-brush-row"}>
      <span>{label}</span>
      <button type="button" title="Reset" disabled={off || value === BRUSH_DEFAULT[key]} onClick={() => setBrush({ [key]: BRUSH_DEFAULT[key] })}>↺</button>
      <output>{off ? "" : text}</output>
      <input type="range" min={min} max={max} step={step} value={value} disabled={off} aria-label={label}
        onChange={(e) => setBrush({ [key]: Number(e.target.value) })} />
    </div>
  );
  if (sow && example) return (
    <div className="pl-brush">
      <Title>{seedName}</Title>
      <div className="pl-brush-rows pl-example">
        <p className="pl-brush-count">Presets can't be planted. Change it first, then plant it.</p>
        <button type="button" className="pl-pill" onClick={() => { const id = useGarden.getState().seedId; if (id) usePlay.getState().edit(id); }}>Make it yours</button>
        <PlantCount />
      </div>
    </div>
  );
  return (
    <div className="pl-brush">
      {haze ? <Title>{seedName || "Plant"}</Title> : <svg viewBox="0 0 96 96" width={96} height={96} aria-hidden="true">
        <line x1={48} y1={48 - r - 6} x2={48} y2={48 + r + 6} />
        <line x1={48 - r - 6} y1={48} x2={48 + r + 6} y2={48} />
        <circle cx={48} cy={48} r={r} className="ring" />
        {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.5} className="seed" />)}
      </svg>}
      <div className="pl-brush-rows">
        {/* How it plants (2026-12-11, garden/plantPlan.ts): a brush of seeds, a drawn Area filled, or Rows dragged out */}
        {sow && !haze && (
          <div className="pl-brush-opts">
            <span>Plant by</span>
            {([["brush", "Brush"], ["area", "Area"], ["rows", "Rows"]] as const).map(([v, label]) => (
              <button key={v} type="button" className={(brush.how ?? "brush") === v ? "on" : ""} onClick={() => setBrush({ how: v })}>{label}</button>
            ))}
          </div>
        )}
        {sow && planning && !haze && (
          <div className="pl-brush-opts">
            <span>Spacing</span>
            {([[0.8, "Tight"], [1.2, "Even"], [1.8, "Wide"]] as const).map(([v, label]) => (
              <button key={v} type="button" className={(brush.space ?? 1.2) === v ? "on" : ""} onClick={() => setBrush({ space: v })}>{label}</button>
            ))}
          </div>
        )}
        {sow && planning && <p className="pl-brush-count">{brush.how === "area" ? "Draw round a patch to fill it with grown plants." : "Drag a rectangle to fill it with rows of grown plants. Mixed plants take turns by row."}</p>}
        {!haze && row("Size", brush.radius, R_MIN, R_MAX, 0.05, `${brush.radius.toFixed(2)} m`, "radius", planning)}
        {!haze && row("Seeds", brush.density, 1, 10, 1, String(brush.density), "density", !sow || planning)}
        {/* 100% = the default staggered start; 0 = everything sown comes up at the same time */}
        {!haze && row("Spread", brush.spread ?? 1, 0, 1, 0.05, (brush.spread ?? 1) === 0 ? "Together" : pct(brush.spread ?? 1), "spread", !sow)}
        {!sow && <p className="pl-brush-count">Drag to remove plants and what has fallen.</p>}
        {/* Formal planting: one seed lands exactly where you click; Grid snaps it, Mirror repeats it left ↔ right */}
        {sow && !planning && (
          <div className="pl-brush-opts two-rows">
            <span>{brush.density === 1 ? "Exact" : "Grid"}</span>
            {[0, 0.5, 1].map((g) => (
              <button key={g} type="button" className={(brush.grid ?? 0) === g ? "on" : ""}
                onClick={() => setBrush({ grid: g, ...(g > 0 ? { density: 1 } : {}) })}>{g ? `${g} m` : "Free"}</button>
            ))}
            <button type="button" className={brush.mirror ? "on" : ""} onClick={() => setBrush({ mirror: !brush.mirror })}>Mirror</button>
          </div>
        )}
        {sow && <p className="pl-brush-count">{haze && !planning && canVine ? "Start on an object to grow a vine. " : ""}{mix > 0 ? `Mixing ${mix + 1} plants. ` : "Shift-click more plants to mix them. "}{planning ? "" : "Sun, water, soil, wind and space decide how far each seed grows."}</p>}
        {sow && <PlantCount />}
      </div>
    </div>
  );
}

/** Survival (2026-12-10): how the picked plant is doing and why (gardenStore stressOf), so the player knows what to
 *  fix: Water, Feed, Thin, Prune the plant shading it, a Channel … */
function PlantHealth({ p }: { p: GardenPlant }) {
  const stress = useGarden((s) => Math.round((s.stress[p.id] ?? 0) * 20) / 20);
  const dying = useGarden((s) => p.cut !== undefined && isAlive(s, p, s.day));
  const causes = useGarden((s) => stressOf(s, p).causes.map((c) => c[0] === "Thirsty" && s.day - p.sowDay < growUntil(s, p) ? "Thirsty, growing slowly" : c[0]).join(", "));
  const state = dying ? "Dying" : stress >= 0.6 ? "Struggling" : stress >= WILT_FROM ? "Wilting" : stress > 0 ? "Under stress" : causes ? "Healthy for now" : "Healthy";
  const steady = useGarden((s) => (s.steady[p.id] ?? 0) >= 0.5);
  const sharing = useGarden((s) => (waterTakenMap(s).get(p.id) ?? 0) >= 8);
  return <p className="pl-health">{state}{causes ? ` · ${causes}` : ""}{sharing ? " · Sharing water with neighbours" : ""}{steady ? " · Watered regularly, blooms better" : ""}</p>;
}

/** Scene: when the plants wear their Styling (garden/bloomStyle.ts), and whether they can die of bad conditions. */
function ScenePanel() {
  const canDie = useGarden((s) => s.canDie);
  return (
    <>
      <Title>Scene</Title>
      <Choice label="Plants can die" value={canDie ? "on" : "off"} onChange={(v) => useGarden.setState({ canDie: v === "on" })}
        options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
      <p>{canDie ? "Plants die after too long without the sun, water, food or space they need. Fix it in time and they recover." : "Bad conditions change plants but don't kill them."}</p>
      <p>Plants show more of your design the better they are cared for. Use Sun, Water and Feed.</p>
      <RenderSwitch />
    </>
  );
}

/** Thin 疏苗 (care as the picture, layer 2, 2026-12-10): drag over a patch and the most crowded seedlings are pulled,
 *  one per dab, until the rest have room; the ones left grow stronger (plant/environment.ts crowdLook). */
function ThinPanel() {
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  return (
    <div className="pl-float pl-tool-panel">
      <Title>Thin</Title>
      <p>Drag over a crowded patch to pull the weakest seedlings. The others grow bigger.</p>
      <DialSlider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
    </div>
  );
}

/** Clean 清扫 (owner, 2026-12-13): sweep up what withered plants left on the ground (garden/Litter.tsx). */
function CleanPanel() {
  const radius = useGarden((s) => s.brush.radius);
  const left = useGarden((s) => s.plants.filter((p) => isLitter(s, p, s.day)).length);
  return (
    <div className="pl-float pl-tool-panel">
      <Title>Clean</Title>
      <p>{left ? "Drag over withered plants to remove them. Growing plants stay." : "Nothing to clean: no withered plants."}</p>
      <DialSlider label="Size" value={radius} min={0.2} max={2} step={0.05} onChange={(r) => useGarden.getState().setBrush({ radius: r })} format={(v) => `${v.toFixed(2)} m`} />
    </div>
  );
}

/** Prune 修剪 (Ecosystem design §7, 2026-12-10): drag over plants that are budding, flowering or going over; they are
 *  cut back to a leafy plant, regrow, flower again and live that much longer, each time a little bushier and lower.
 *  Up to MAX_PRUNES times a plant. */
/** Topiary 造型修剪 (owner, 2026-12-12; replaced Prune): shape plants into spheres, cubes, cones, arches or any closed
 *  outline drawn on the ground (letters, figures). Click the ground to place a shape, or with Draw drag a closed
 *  outline; drag a shape to move it; pick one to change its size and turn it. Plants standing in it take its form
 *  (garden/topiary.ts): set before Grow they grow to fill it, grown ones are cut to it. */
const TOPIARY_SHAPES = [["sphere", "Sphere"], ["cube", "Cube"], ["cone", "Cone"], ["arch", "Arch"], ["outline", "Draw"]] as const;
function TopiaryPanel() {
  const brush = useGarden((s) => s.brush);
  const sel = useGarden((s) => s.topiaries.find((t) => t.id === s.selTopiary));
  const count = useGarden((s) => s.topiaries.length);
  const grown = useGarden((s) => (sel ? s.plants.filter((p) => isShrub(s.kinds[p.kind]) && topiaryOf([sel], p.x, p.z)).length : 0));
  const others = useGarden((s) => (sel ? s.plants.filter((p) => !isShrub(s.kinds[p.kind]) && topiaryOf([sel], p.x, p.z)).length : 0));
  const g = useGarden.getState();
  const shape = brush.topiaryShape ?? "sphere";
  const up = (patch: Partial<NonNullable<typeof sel>>) => sel && g.updateTopiary(sel.id, patch);
  const m = (v: number) => `${v.toFixed(2)} m`;
  return (
    <div className="pl-float pl-shape">
      <Title>Topiary</Title>
      <div className="pl-shape-row pl-wrap">
        {TOPIARY_SHAPES.map(([k, label]) => (
          <button key={k} type="button" className={shape === k ? "on" : ""} onClick={() => { g.setBrush({ topiaryShape: k }); useGarden.setState({ selTopiary: null }); }}>{label}</button>
        ))}
      </div>
      {!sel && (
        <>
          <p>{shape === "outline" ? "Draw a closed outline on the ground." : "Click the ground to place the shape."} Branched plants in it take its form. Drag a shape to move it, click it to change it.</p>
          <DialSlider label="Size" value={brush.topiarySize ?? 1} min={0.2} max={4} step={0.05} onChange={(topiarySize) => g.setBrush({ topiarySize })} format={m} />
          <DialSlider label="Height" value={brush.topiaryHeight ?? 1} min={0.1} max={3} step={0.05} onChange={(topiaryHeight) => g.setBrush({ topiaryHeight })} format={m} />
        </>
      )}
      {sel && (
        <>
          <p>{grown} shrub{grown === 1 ? "" : "s"} in it{others ? ` (${others} other plant${others === 1 ? "" : "s"} left as they are)` : ""}. Drag it on the ground to move it.</p>
          <DialSlider label="Width" value={sel.w} min={0.15} max={8} step={0.05} onChange={(w) => up({ w })} format={m} />
          <Slider label="Depth" value={sel.d} min={0.15} max={8} step={0.05} onChange={(d) => up({ d })} format={m} />
          <DialSlider label="Height" value={sel.h} min={0.1} max={3} step={0.05} onChange={(h) => up({ h })} format={m} />
          <Slider label="Turn" value={Math.round(((((sel.rot * 180) / Math.PI) % 360) + 360) % 360)} min={0} max={359} step={1} onChange={(deg) => up({ rot: (deg * Math.PI) / 180 })} format={(v) => `${v}°`} />
          <div className="pl-shape-row pl-wrap">
            <button type="button" onClick={() => g.removeTopiary(sel.id)}>Delete shape</button>
            <button type="button" onClick={() => useGarden.setState({ selTopiary: null })}>Done</button>
          </div>
        </>
      )}
      {!sel && count > 0 && (
        <div className="pl-shape-row pl-wrap">
          <button type="button" onClick={() => useGarden.setState({ topiaries: [], selTopiary: null })}>Clear shapes</button>
        </div>
      )}
    </div>
  );
}

/** Select 选择: paint over plants with the brush to pick them (Shift adds to the picking). One plant: its species,
 *  family, age, life here; more: how many. Remove takes them all out. */
function Inspector() {
  const ids = useGarden((s) => s.selected);
  const p = useGarden((s) => (s.selected.length === 1 ? s.plants.find((x) => x.id === s.selected[0]) : undefined));
  const kind = useGarden((s) => (p ? s.kinds[p.kind] : undefined));
  const meta = useGarden((s) => (p ? s.kindMeta[p.kind] : undefined));
  const env = useGarden((s) => s.env);
  const day = useGarden((s) => s.day);
  if (!ids.length) return <div className="pl-float pl-tool-panel"><Title>Select</Title></div>;
  const actions = (
    <div className="pl-chips">
      <button type="button" className="pl-chip" onClick={() => useGarden.getState().removePlants(ids)}>Remove</button>
      <button type="button" className="pl-chip" onClick={() => useGarden.getState().select([])}>✕</button>
    </div>
  );
  if (!p || !kind) return <div className="pl-float pl-tool-panel pl-editor"><Title>{ids.length} plants</Title>{actions}</div>;
  const info = kindInfo(kind, env);
  const fam = CLASS_BY_ID[needsInfo(kind).classId];
  return (
    <div className="pl-float pl-tool-panel pl-editor">
      <Title>{meta?.name ?? "Plant"}</Title>
      <p>{fam.en} · Day {Math.floor(day - p.sowDay)} · Life {Math.round(info.cycle)} days</p>
      <p>Roots {rootsOf(kind).toFixed(1)} m · {SPREAD_WORDS[spreadOf(kind).mode]}</p>
      <PlantHealth p={p} />
      {actions}
    </div>
  );
}

const STYLES: { value: MaterialType; label: string }[] = [
  { value: "natural", label: "Natural" },
  { value: "pearl", label: "Pearl" },
  { value: "dream", label: "Dream" },
  { value: "frost", label: "Frost" },
  { value: "glitch", label: "Glitch" },
  { value: "toon", label: "Woodcut" },
];
const PARTS: PartName[] = ["stem", "leaves", "petals", "center", "sepals", "fruit"];

/** Species 物种: pick a planted species and change it; every plant of it updates. Then keep it in Construct:
 * overwrite the flower it came from, or save it as a new flower (owner, 2026-12-08). */
const SPECIES_LOOKS = STARTERS.slice(0, 12);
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
      const name = window.prompt("Name", `${m?.name ?? "Flower"} 2`);
      if (!name) return;
      const id = play.addFlower(name, kind);
      useGarden.getState().setKindMeta(k, { name, flowerId: id });
    }
  };
  return (
    <div className="pl-editor">
      <Title>Species</Title>
      <div className="pl-chips">
        {planted.map((id) => (
          <button key={id} type="button" className={k === id ? "pl-chip on" : "pl-chip"} onClick={() => setK(id)}>
            {meta[id]?.name ?? id} × {n[id]}
          </button>
        ))}
      </div>
      {kind && (
        <>
          <ColorPicker label="Petal color" value={kind.parts.petals.shape.color} onChange={(c) => shape("petals", c)} />
          <ColorPicker label="Leaf color" value={kind.parts.leaves.shape.color} onChange={(c) => shape("leaves", c)} />
          <Choice label="Style" value={style} options={STYLES} onChange={(type) => allParts((p) => ({ ...p, material: { ...p.material, type } }))} />
          <h3>Materials</h3>
          <LookTiles className="pl-recipes" recipes={SPECIES_LOOKS} onPick={(r) => allParts((p) => ({ ...p, color: r.a.color, material: r.a.material, mix: r.mix }))} />
          <p>Every {m?.name} in the garden changes. Keep it:</p>
          <div className="pl-chips">
            {m?.flowerId && <button type="button" className="pl-chip" onClick={() => keep("overwrite")}>Overwrite the flower</button>}
            <button type="button" className="pl-chip" onClick={() => keep("new")}>Save as a new flower</button>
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
      <Title>Light</Title>
      <Choice label="Light" value={light.mode} onChange={(mode) => setLight({ mode })} options={[{ value: "soft", label: "Soft" }, { value: "cinema", label: "Cinema" }]} />
      <Slider label="Environment" value={light.env} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(env) => setLight({ env })} />
      {light.mode === "cinema" && <Slider label="Darkness" value={light.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => setLight({ dark })} />}
    </div>
  );
}

/** How full the garden is (gardenStore plantRoom): the grown plants of their limit, and the seeds waiting for Grow. */
function PlantCount() {
  const { grown, seeds, left } = useGarden(useShallow(plantRoom));
  return (
    <p className={left ? "pl-brush-count" : "pl-brush-count full"}>
      Plants {grown} / {MAX_PLANTS}{seeds > 0 && ` · ${seeds} ${seeds === 1 ? "seed" : "seeds"}`}{!left && (grown >= MAX_PLANTS ? " · Garden full" : " · Press Grow to go on")}
    </p>
  );
}

/** Haze: the panel with no tool in hand. */
function InfoPanel() {
  return (
    <div className="pl-float pl-tool-panel">
      <Title>Garden</Title>
      <p>Pick Care, Plant, Build or Clear, then a tool. Drag to look around.</p>
      <PlantCount />
    </div>
  );
}

/** Haze: Clear's Brush. */
function ErasePanel() {
  return (
    <div className="pl-float pl-tool-panel">
      <Title>Clear</Title>
      <p>Drag over plants and vines to remove them. Plants, Grass, Ground, Objects and All clear everything of that kind.</p>
      <PlantCount />
    </div>
  );
}

/** Haze: everything that isn't a tool, top right (owner's layout sketch, 2026-12-13). */
function GardenMenu() {
  const [open, setOpen] = useState(false);
  const stands = useGarden((s) => s.plants.length > 0);
  return (
    <div className="pl-menu">
      <PullMenu open={open} onOpen={setOpen} bubbles extra={OWNER && <><LookSwitch className="ed-menu-look" /><LabLinks className="ed-menu-labs" /></>}>
        <button type="button" onClick={() => usePlay.getState().go("title")}>Home</button>
        <button type="button" onClick={() => usePlay.getState().go("construct")}>Construct</button>
        <button type="button" onClick={() => usePlay.getState().go("gallery")}>Gallery</button>
        {stands && <SaveButton />}
      </PullMenu>
    </div>
  );
}

/** The first visit, step by step (owner, 2026-12-13): pick, sow, brush, care, grow, look, keep. */
const GUIDE: GuideStep[] = [
  { at: ".pl-strip .pl-plant", side: "bottom", text: "Your plants. Pick one of your own and plant it; a preset has to be changed first. Shift-click more to mix them." },
  { at: "[data-tool=area]", side: "top", text: "Now drag over the ground. Brush scatters seeds, Area fills a patch, Row plants in lines." },
  { at: ".pl-dial2", side: "right", text: "Your brush. Pull a dot outward for a bigger brush or more seeds, push it in for less." },
  { at: "[data-group=care]", side: "top", text: "Care: sun, water, food and wind shape how every plant grows. Paint them on the ground." },
  { at: "[data-group=care]", side: "top", text: "Not every seed sprouts, and not every plant blooms. Keep an eye on them: without good care they die. That can be very beautiful too." },
  { at: "[data-group=build]", side: "top", text: "Build: add paths, objects and more to your garden." },
  { at: ".pl-grow", side: "bottom", starts: true, text: "Ready? Press Grow and watch your garden come up." },
  { at: ".pl-axes", side: "bottom", text: "Look around: drag here to turn the view, or go straight to Top, Front or Side." },
  { at: ".pl-walk-go", side: "right", text: "Walk takes you down among your plants. You can clean, care, plant and build there too." },
  { at: ".pl-menu .ed-menu", side: "bottom", text: "Every time you leave, the picture of your garden in the Gallery is made anew. Save adds one more picture; the ones before it stay as they are." },
  { at: ".pl-grow", side: "bottom", text: "While you are away, your garden grows on by itself. Come back in a few minutes or an hour and there are new seedlings; after a day some plants have withered and others have taken their place. Set how fast it grows in the Gallery." },
];

type Side = "species" | "scene" | "light";

const ready = () => gardenSettled() && !warming();
export function Botanical() {
  // built while nobody looks: all plants at once (GardenView's BUILD_QUEUE lets in one or two a frame otherwise)
  const loading = useHold((s) => s.phase === "load");
  useLayoutEffect(() => { catchUp.on = warmDraw.on = loading; return () => { catchUp.on = warmDraw.on = false; }; }, [loading]);
  // Plant is picked on arrival, so the brush panel shows right away (owner, 2026-12-09); the flower in hand comes
  // from the Your plants drawer. Clicking a tool picks it; clicking it again puts it down.
  const [tool, setTool] = useState<Tool | null>("seeds"), example = useExampleInHand();
  const [group, setGroup] = useState<Group>("Plant");
  // a vine needs something to climb
  const canVine = useGarden((s) => s.props.length > 0 || s.vines.length > 0);
  useEffect(() => { if (tool === "vines" && !canVine) setTool("seeds"); }, [tool, canVine]);
  const [place, setPlace] = useState<Place | null>("plant"); // the group open on Haze's bar
  const pickGroup = (name: Group) => { setGroup(name); setTool(GROUPS.find(([n]) => n === name)![1][0][0]); };
  const [top, setTop] = useState<HTMLElement | null>(null); // where the dock's panels put their name (Title)
  const [plantsOpen, setPlantsOpen] = useState(false);
  const holdPlant = () => { setGroup("Plant"); setPlace("plant"); if (tool !== "vines") setTool("seeds"); };
  const [side, setSide] = useState<Side | null>(null);
  // No time running on its own (owner, 2026-12-11): the garden grows only when Grow is pressed (GrowRun.tsx).
  useEffect(() => {
    startGardenSave();
    useGarden.getState().setPlaying(false);
    // No global controls (owner, 2026-12-11: "only the brushes"): sun, water and wind stay at their defaults (as
    // designed), also in gardens saved with other values. The Sun, Water and Wind brushes change them where painted.
    useGarden.getState().setEnv({ ...ENV_DEFAULT });
    // …but while the player is away it goes on slowly by itself (owner, 2026-12-13; garden/away.ts)
    const back = () => { if (enterGarden()) forgetRun(); }; // the last Grow can't be replayed on another garden
    const seen = () => { if (!document.hidden) return back(); if (!held()) renewPicture(); leaveGarden(); };
    back();
    document.addEventListener("visibilitychange", seen);
    return () => { document.removeEventListener("visibilitychange", seen); leaveGarden(); useGarden.getState().setPlaying(false); };
  }, []);
  useEffect(() => {
    useGarden.getState().setBrush({ mode: tool && !(example && TOOL_BRUSH[tool] === "sow") ? TOOL_BRUSH[tool] : "look" });
    useGarden.setState({ editing: false, selProp: null, selVine: null });
    if (tool !== "select") useGarden.getState().select([]);
  }, [tool, example]);
  const sides = useMemo(() => [
    { id: "species" as const, label: "Species" },
    { id: "scene" as const, label: "Scene" },
    { id: "light" as const, label: "Light" },
  ], []);
  // White background, day light at any hour (owner, 2026-12-09): the real-time sun and dark night are off for now
  // (GardenView realSun), so the panels stay light too.
  const dark = false;
  // Set up, then let it grow (GrowRun.tsx): while a run is on, the tools wait
  const growing = useGrowing();
  // First person (Walk.tsx): the bar, and what the tool in hand needs. It starts with Clean in hand, if anything lies about.
  const foot = useWalk((s) => s.phase), walking = foot !== "off";
  const walk = () => {
    const s = useGarden.getState(), dirty = s.plants.some((p) => isLitter(s, p, s.day));
    setTool(dirty ? "clean" : null); setPlace(dirty ? "care" : null); setGroup("Arrange"); setSide(null); setPlantsOpen(false); startWalk();
  };
  useEffect(() => { if (foot === "out") { setTool(null); setPlace(null); } }, [foot]);
  const needs = { dial: !!tool, dock: !!tool && !["clean", "thin", "erase", "select"].includes(tool), strip: tool === "seeds" };
  const keep = foot === "on" || foot === "out" ? [".pl-walk button, .pl-bar-span", needs.dial && ".pl-dial2, .pl-dial-name", needs.dock && ".pl-dock > *", needs.strip && ".pl-strip .pl-plants-body"].filter(Boolean).join() : undefined;
  useEffect(() => { if (foot !== "out") reframe(); }, [foot, keep]);
  const haze = useLook() === "haze";
  const { tex } = useHaze("garden", haze);
  const sky = haze ? tex : undefined;
  const how = useGarden((s) => s.brush.how ?? "brush");
  // Clear: the first press asks, the second within 3 s does it
  const [sure, setSure] = useState<string | null>(null);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(null), 3000);
    return () => window.clearTimeout(t);
  }, [sure]);
  const nothing = useGarden(useShallow((s) => (place === "clear" ? nothingOf(s) : [])));
  const pickBar = (id: string) => {
    if (id in CLEAR_HINT) {
      if (sure === id) clearGarden(id as ClearWhat);
      return setSure(sure === id ? null : id);
    }
    setSure(null);
    if (id in HOW) {
      if (tool === "seeds" && how === id) return setTool(null);
      useGarden.getState().setBrush({ how: id as "brush" | "area" | "rows" });
      return setTool("seeds");
    }
    setTool(tool === id ? null : id as Tool);
  };
  const toolPanel = (
    <>
        {tool === "select" && <Inspector />}
        {tool === "vines" && <VinePanel />}
        {tool === "grass" && <GrassPanel />}
        {tool === "seeds" && <BrushPanel sow />}
        {tool === "thin" && <ThinPanel />}
        {tool === "clean" && <CleanPanel />}
        {tool === "erase" && <ErasePanel />}
        {tool === "topiary" && <TopiaryPanel />}
        {(tool === "sun" || tool === "water" || tool === "nutr") && <EnvBrushPanel which={tool} />}
        {tool === "wind" && <WindBrushPanel />}
        {tool === "path" && <PathPanel />}
        {tool === "ground" && <GroundPanel />}
        {tool === "objects" && <ObjectsPanel />}
    </>
  );
  return (
    <div className={["pl-screen garden", haze ? "laid" : "", dark ? "dark" : "", growing ? "growing" : "", walking ? "walking" : "", foot === "on" ? `on-foot${needs.dial ? " w-dial" : ""}${needs.dock ? " w-dock" : ""}${needs.strip ? " w-strip" : ""}` : "", (side && !haze) || (tool && TALL.includes(tool)) ? "docked" : ""].filter(Boolean).join(" ")} data-keep={keep}>
      <div className="pl-stage">
        <GardenView sky={sky}>
          <ViewBridge />
          <WalkCamera />
          <SceneReady settled={ready} />
        </GardenView>
        <div className="pl-axes"><AxisTile /><ViewSwitch auto={!walking && (tool === "sun" || tool === "water" || tool === "nutr" || tool === "wind")} onWalk={haze ? undefined : walk} />{!haze && <ShapesToggle />}</div>
        {haze ? (
          <>
            <PanelFrame />
            <button type="button" className="pl-walk-go" data-walk title="Walk through your garden" onClick={(e) => { e.currentTarget.blur(); walk(); }}>Walk</button>
            <YourPlants open onPick={holdPlant} />
            <GardenMenu />
            <GardenDial tool={tool} />
            {/* opening a group only shows its tools; closing it puts the tool down */}
            <GardenBar open={place} onOpen={(id) => { setPlace(id as Place | null); setSure(null); if (!id || id === "clear" || tool === "erase") setTool(null); }} asking={sure} active={tool === "seeds" ? how : tool} onTool={pickBar}
              groups={BAR.map((g) => ({ id: g.id, title: g.title, tools: g.tools.map(([id, label]) => ({ id, label, hint: HOW[id] ?? CLEAR_HINT[id as ClearWhat] ?? HINT[id as Tool], off: nothing.includes(id) })) }))} />
          </>
        ) : (<>
          <Clock />
          <nav className="pl-tools">
            {GROUPS.map(([name, tools]) => (
              <Fragment key={name}>
                <button type="button" className="pl-toolset" aria-expanded={group === name} onClick={() => pickGroup(name)}>{name}</button>
                {group === name && tools.map(([t, label]) => (
                  <button key={t} type="button" className={tool === t ? "on" : ""} aria-pressed={tool === t} disabled={t === "vines" && !canVine}
                    title={t === "vines" && !canVine ? "Place an object first: vines climb it" : undefined} onClick={() => setTool(tool === t ? null : t)}>{label}</button>
                ))}
                {group === name && name === "Arrange" && <ClearAllButton />}
              </Fragment>
            ))}
          </nav>
        </>)}
        {/* not in Haze (owner, 2026-12-13) */}
        {!haze && <nav className="pl-tools right">
          {sides.map((s) => (
            <button key={s.id} type="button" className={side === s.id ? "on" : ""} onClick={() => setSide(side === s.id ? null : s.id)}>{s.label}</button>
          ))}
        </nav>}
        {/* Every panel the garden opens sits bottom right, where the brush panel is (owner, 2026-12-09): the side
            panel (Species / Scene / Light / Time) stacked over the tool's panel (brush or Select). */}
        <DockTop.Provider value={haze ? top : null}>
        <div className="pl-dock">
          {haze && <div className="pl-dock-name" ref={setTop} />}
          {side && !haze && (
            <div className="pl-float pl-side-panel">
              {side === "species" && <SpeciesPanel />}
              {side === "light" && <LightPanel />}
              {side === "scene" && <ScenePanel />}
            </div>
          )}
          {toolPanel}
          {haze && !tool && <InfoPanel />}
        </div>
        </DockTop.Provider>
        {!haze && <YourPlants open={plantsOpen} onToggle={() => setPlantsOpen(!plantsOpen)} onPick={holdPlant} />}
        <GrowBar save={!haze} onStart={() => { setTool(null); setPlace(null); setSide(null); setPlantsOpen(false); }} />
        {!haze && <div className="pl-ways">
          <button type="button" className="pl-pill" onClick={() => usePlay.getState().go("construct")}>◀ Construct</button>
          <button type="button" className="pl-pill" onClick={() => usePlay.getState().go("gallery")}>Gallery ▶</button>
        </div>}
        {!haze && <Tip id="garden" text="Set up the garden: sow your flowers, shape the ground's sun, water and soil, add shapes. Then press Grow and watch them grow into full bloom; change things and Grow again." />}
        {haze && <Guide id="guide-garden" steps={GUIDE} wait={growing || walking} />}
        <WalkBar tool={!!tool} />
      </div>
    </div>
  );
}
