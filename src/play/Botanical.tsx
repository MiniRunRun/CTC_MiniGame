// Botanical Garden 植物园 (player site, owner's sketch, docs/GARDEN_UX.md §8): the Digital Garden's world and store
// (src/garden/) with the player's layout on top:
//   top:    date · BOTANICAL GARDEN · time (real date and local time; the sun follows the real clock)
//   corners: XYZ view gizmo (top left, in the 3D view) · Global Control 天气 (top right: sun / irrigation / wind)
//   left:   Plant 种植 (the player's flowers → sow brush) · Select 选择 (pick a plant → inspector) · Clean 擦除 (erase brush)
//   right:  Species 物种 (edit a planted species: every plant of it updates; overwrite the flower or save as new) ·
//           Scene 场景 · Light 光影 · Time 时间 (Light and Time work, Scene is a placeholder)
//   bottom: timeline = garden days. Growth runs in real time; drag to skip ahead (or back).
import { useEffect, useMemo, useRef, useState } from "react";
import { AxisTile, ViewBridge, ViewSwitch } from "./AxisTile";
import { TickTimeline } from "./Construct";
import { setSeedlingOnly, useReveal } from "./reveal";
import GardenView from "../garden/GardenView";
import { growUntil, waterTakenMap, isAlive, kindInfo, sproutChance, stressOf, WILT_FROM, lapsePace, MAX_PLANTS, MAX_PRUNES, lifeSpan, needsInfo, timelineEnd, useGarden, type BrushMode, type GardenPlant } from "../garden/gardenStore";
import { emptyField, sampleField, windAt } from "../garden/envField";
import { GROUND_HALF } from "../garden/gardenStore";
import { CLASS_BY_ID } from "../plant/taxonomy";
import { Choice, ColorPicker, Slider, pct } from "../ui/controls";
import type { MaterialType, PartName, PlantSpec } from "../plant/spec";
import { STARTERS } from "../lab/labStore";
import { RecipeTile } from "./Construct";
import { startGardenSave } from "./gardenSave";
import { ENV_DEFAULT } from "../plant/environment";
import { PROP_TYPES } from "../garden/props";
import { usePlay } from "./playStore";
import { Tip } from "./Tip";
import { usePlantThumbs } from "./Thumbs";
import { GrowBar, useGrowing } from "./GrowRun";
import { RenderSwitch } from "./RenderSwitch";
import { rootsOf, spreadOf, SPREAD_WORDS } from "../plant/roots";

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
      <b>Botanical Garden</b>
      <span>{two(now.getHours())}:{two(now.getMinutes())}</span>
    </div>
  );
}

// ── Two maps, top right (owner, 2026-12-11: "global control 改为两个 map，一个是 water 那些 global control 的 map，
// 一个是 plant 的规划 map"). Both are the bed seen from above (x right, z down, ±GROUND_HALF). Environment: the
// sun, water or wind where it stands (global + painted), and the global sliders when opened. Planting: the plants
// as dots in their flower color and the outlines of every Area / Rows planting, with the ground outlines' switch.
type EnvLayer = "water" | "sun" | "wind";
const MAP_PX = 64; // canvas cells across (drawn at the tile's size by CSS)
const toWorld = (i: number) => ((i + 0.5) / MAP_PX * 2 - 1) * GROUND_HALF;
const toMap = (v: number, size: number) => ((v / GROUND_HALF + 1) / 2) * size;
function useMapCanvas(draw: (c: CanvasRenderingContext2D, size: number) => void, deps: unknown[]) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) draw(c, MAP_PX);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}
function EnvMapCanvas({ layer, className }: { layer: EnvLayer; className?: string }) {
  const env = useGarden((s) => s.env);
  const field = useGarden((s) => s.field);
  const v = useGarden((s) => s.field.v);
  const ref = useMapCanvas((c, n) => {
    const img = c.createImageData(n, n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = toWorld(i), z = toWorld(j), o = (j * n + i) * 4;
      if (layer === "wind") {
        const w = Math.min(1, windAt(env, field, x, z).wind / 100);
        img.data.set([225 - 90 * w, 232 - 60 * w, 238 - 20 * w, 255], o);
      } else {
        const k = Math.max(0, Math.min(1, ((layer === "sun" ? env.sun + sampleField(field.sun, x, z) : env.water + sampleField(field.water, x, z))) / 100));
        img.data.set(layer === "sun" ? [250 - 10 * k, 246 - 60 * k, 236 - 190 * k, 255] : [238 - 200 * k, 242 - 120 * k, 236 - 20 * k, 255], o);
      }
    }
    c.putImageData(img, 0, 0);
    if (layer === "wind") {
      // arrows every 16 cells, pointing downwind
      c.strokeStyle = "rgba(40,60,80,.8)"; c.lineWidth = 1.5;
      for (let j = 8; j < n; j += 16) for (let i = 8; i < n; i += 16) {
        const w = windAt(env, field, toWorld(i), toWorld(j)), a = (w.windDir * Math.PI) / 180, l = 3 + 4 * Math.min(1, w.wind / 100);
        c.beginPath(); c.moveTo(i - Math.cos(a) * l, j - Math.sin(a) * l); c.lineTo(i + Math.cos(a) * l, j + Math.sin(a) * l); c.stroke();
      }
    }
  }, [layer, env, v]);
  return <canvas ref={ref} width={MAP_PX} height={MAP_PX} className={className ?? "pl-map-canvas"} />;
}
function PlotMapCanvas({ className }: { className?: string }) {
  const plots = useGarden((s) => s.plots);
  const kinds = useGarden((s) => s.kinds);
  // the living plants: redrawn when the plant list changes or a day passes (selectors stay cheap: they run every frame)
  const plants = useGarden((s) => s.plants);
  const day = useGarden((s) => Math.floor(s.day));
  const ref = useMapCanvas((c, n) => {
    const g = useGarden.getState();
    c.clearRect(0, 0, n, n);
    c.fillStyle = "#e9e4d8"; c.fillRect(0, 0, n, n);
    for (const p of plots) {
      c.beginPath();
      p.outline.forEach(([x, z], k) => (k ? c.lineTo(toMap(x, n), toMap(z, n)) : c.moveTo(toMap(x, n), toMap(z, n))));
      c.closePath();
      c.fillStyle = "rgba(43,200,94,.18)"; c.fill();
      c.setLineDash([3, 2]); c.strokeStyle = "rgba(30,120,60,.9)"; c.lineWidth = 1; c.stroke(); c.setLineDash([]);
    }
    for (const p of plants) {
      if (!isAlive(g, p, day)) continue;
      c.fillStyle = kinds[p.kind]?.parts.petals.color.ramp?.[0] ?? "#5a8a3a";
      c.beginPath(); c.arc(toMap(p.x, n), toMap(p.z, n), 1.6, 0, Math.PI * 2); c.fill();
    }
  }, [plots, kinds, plants, day]);
  return <canvas ref={ref} width={MAP_PX} height={MAP_PX} className={className ?? "pl-map-canvas"} />;
}
function Weather() {
  const [open, setOpen] = useState<"env" | "plots" | null>(null);
  const [layer, setLayer] = useState<EnvLayer>("water");
  const env = useGarden((s) => s.env);
  const setEnv = useGarden((s) => s.setEnv);
  const plots = useGarden((s) => s.plots);
  const showPlots = useGarden((s) => s.showPlots);
  const removePlot = useGarden((s) => s.removePlot);
  return (
    <div className="pl-weather">
      <div className="pl-maps">
        <button type="button" className={open === "env" ? "ed-tile pl-map on" : "ed-tile pl-map"} onClick={() => setOpen(open === "env" ? null : "env")}
          title="Environment map: sun, water and wind across the bed" aria-expanded={open === "env"}>
          <EnvMapCanvas layer={layer} />
          <b>Environment</b>
        </button>
        <button type="button" className={open === "plots" ? "ed-tile pl-map on" : "ed-tile pl-map"} onClick={() => setOpen(open === "plots" ? null : "plots")}
          title="Planting map: your plants and the areas and rows you planted" aria-expanded={open === "plots"}>
          <PlotMapCanvas />
          <b>Planting</b>
        </button>
      </div>
      {plots.length > 0 && (
        <button type="button" className="pl-pill pl-plots-toggle" onClick={() => useGarden.setState({ showPlots: !showPlots })}>
          {showPlots ? "Hide planted areas" : "Show planted areas"}
        </button>
      )}
      {open === "env" && (
        <div className="pl-float pl-editor">
          <EnvMapCanvas layer={layer} className="pl-map-big" />
          <Choice label="Map" value={layer} onChange={(v) => setLayer(v as EnvLayer)}
            options={[{ value: "water", label: "Water" }, { value: "sun", label: "Sun" }, { value: "wind", label: "Wind" }]} />
          {/* 50 = the plants as designed; each control has its own Reset (owner, 2026-12-09) */}
          <div className="pl-env-row"><Slider label="☀ Sun" value={env.sun} min={0} max={100} step={1} onChange={(sun) => setEnv({ sun })} />
            <button type="button" className="pl-env-reset" onClick={() => setEnv({ sun: ENV_DEFAULT.sun, sunDir: ENV_DEFAULT.sunDir })}>Reset</button></div>
          <Dial label="Sun direction" value={env.sunDir} icon="☀" onChange={(sunDir) => setEnv({ sunDir })} />
          <div className="pl-env-row"><Slider label="💧 Water" value={env.water} min={0} max={100} step={1} onChange={(water) => setEnv({ water })} />
            <button type="button" className="pl-env-reset" onClick={() => setEnv({ water: ENV_DEFAULT.water })}>Reset</button></div>
          <div className="pl-env-row"><Slider label="🌬 Wind" value={env.wind} min={0} max={100} step={1} onChange={(wind) => setEnv({ wind })} />
            <button type="button" className="pl-env-reset" onClick={() => setEnv({ wind: ENV_DEFAULT.wind, windDir: ENV_DEFAULT.windDir })}>Reset</button></div>
          <Dial label="Wind direction" value={env.windDir} icon="➤" onChange={(windDir) => setEnv({ windDir })} />
        </div>
      )}
      {open === "plots" && (
        <div className="pl-float pl-editor">
          <PlotMapCanvas className="pl-map-big" />
          {plots.length === 0 ? <p>Plant by Area or Rows (Plant tool) and the patch shows here and on the ground.</p> : (
            <>
              <Choice label="Outlines on the ground" value={showPlots ? "on" : "off"} onChange={(v) => useGarden.setState({ showPlots: v === "on" })}
                options={[{ value: "on", label: "Show" }, { value: "off", label: "Hide" }]} />
              <ul className="pl-plot-list">
                {plots.map((p) => (
                  <li key={p.id}>
                    <span>{p.how === "rows" ? "Rows" : "Area"} · {p.name} · {p.planted}</span>
                    <button type="button" className="pl-env-reset" title="Remove this outline (the plants stay)" onClick={() => removePlot(p.id)}>Remove</button>
                  </li>
                ))}
              </ul>
              <button type="button" className="pl-env-reset" onClick={() => useGarden.setState({ plots: [] })}>Remove all outlines</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Direction dial: drag around the circle to point it (0° = right, clockwise on screen). */
function Dial({ label, value, icon, onChange }: { label: string; value: number; icon: string; onChange: (deg: number) => void }) {
  const set = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const a = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    onChange(Math.round((a + 360) % 360));
  };
  const a = (value * Math.PI) / 180;
  return (
    <label className="ctl pl-dial">
      <span className="ctl-label">{label}</span>
      <svg width={56} height={56} viewBox="-28 -28 56 56" style={{ touchAction: "none", cursor: "grab" }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(e); }}
        onPointerMove={(e) => { if (e.buttons) set(e); }}>
        <circle r={25} fill="none" stroke="currentColor" strokeOpacity={0.25} />
        <line x1={0} y1={0} x2={Math.cos(a) * 18} y2={Math.sin(a) * 18} stroke="currentColor" strokeWidth={2} />
        <text x={Math.cos(a) * 18} y={Math.sin(a) * 18} fontSize={12} textAnchor="middle" dominantBaseline="central"
          transform={icon === "➤" ? `rotate(${value} ${Math.cos(a) * 18} ${Math.sin(a) * 18})` : undefined}>{icon}</text>
      </svg>
      <span className="ctl-value">{value}°</span>
    </label>
  );
}

type Tool = "plant" | "select" | "clean" | "thin" | "prune" | "shape" | "sun" | "water" | "nutr" | "wind" | "prop" | "vine";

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
function PropPanel() {
  const type = useGarden((s) => s.propType);
  const size = useGarden((s) => s.propSize);
  const thick = useGarden((s) => s.tubeThick);
  const rise = useGarden((s) => s.tubeRise);
  const editing = useGarden((s) => s.editing);
  const sel = useGarden((s) => s.props.find((p) => p.id === s.selProp));
  const g = useGarden.getState();
  return (
    <div className="pl-float pl-shape">
      <h2>Shapes</h2>
      <ModeSwitch add="Place" />
      {!editing && (
        <>
          <p>{type === "tube"
            ? "Drag from the ground or a shape: up into the air, or along surfaces (Shift: surfaces only)."
            : "Click the ground to place, or a shape to stack on it. Brush Plant over shapes to grow vines."}</p>
          <div className="pl-shape-types">
            {PROP_TYPES.map((t) => (
              <button key={t.id} type="button" className={type === t.id ? "on" : ""} onClick={() => useGarden.setState({ propType: t.id })}>{t.label}</button>
            ))}
          </div>
          {type === "tube" ? (
            <>
              <Slider label="Thickness" value={thick} min={0.01} max={0.2} step={0.005} onChange={(tubeThick) => useGarden.setState({ tubeThick })} format={(v) => `${Math.round(v * 200)} cm`} />
              <Slider label="Rise" value={rise} min={0} max={2} step={0.05} onChange={(tubeRise) => useGarden.setState({ tubeRise })} format={(v) => `${v.toFixed(2)} m`} />
            </>
          ) : (
            <Slider label="Size" value={size} min={0.3} max={2.5} step={0.05} onChange={(propSize) => useGarden.setState({ propSize })} format={(v) => `${v.toFixed(2)} m`} />
          )}
        </>
      )}
      {editing && !sel && <p>Click a shape to pick it, then drag to move it.</p>}
      {editing && sel && (
        <>
          <p>{sel.type === "tube" ? "Drawn tube" : PROP_TYPES.find((t) => t.id === sel.type)?.label}: drag it to move.</p>
          <Slider label={sel.type === "tube" ? "Scale" : "Size"} value={sel.size} min={0.3} max={2.5} step={0.05} onChange={(size) => g.updateProp(sel.id, { size })} format={(v) => (sel.type === "tube" ? `${Math.round(v * 100)}%` : `${v.toFixed(2)} m`)} />
          {sel.type === "tube" && <Slider label="Thickness" value={sel.thick ?? 0.05} min={0.01} max={0.2} step={0.005} onChange={(t) => g.updateProp(sel.id, { thick: t })} format={(v) => `${Math.round(v * 200 * sel.size)} cm`} />}
          <Slider label="Height" value={sel.y} min={0} max={3} step={0.05} onChange={(y) => g.updateProp(sel.id, { y })} format={(v) => `${v.toFixed(2)} m`} />
          <Slider label="Turn" value={Math.round(((sel.rot * 180) / Math.PI + 360) % 360)} min={0} max={360} step={5} onChange={(d) => g.updateProp(sel.id, { rot: (d * Math.PI) / 180 })} format={(v) => `${v}°`} />
          <div className="pl-shape-row">
            <button type="button" onClick={() => g.removeProp(sel.id)}>Delete shape</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Vines, part of the Plant tool (owner, 2026-12-09; merged into Plant 2026-12-10): with the Plant brush, a stroke that
 *  starts on a shape grows the chosen flower along it as a vine (the brush sits on the shape's surface). Edit vines =
 *  click a vine to pick it, then change its settings, regrow it, swap its flower or delete it. Clean erases vines
 *  under the brush too. Shown once the garden has shapes or vines. */
function VinePanel({ open, onOpen }: { open: boolean; onOpen: (open: boolean) => void }) {
  const shown = useGarden((s) => s.props.length > 0 || s.vines.length > 0);
  const draw = useGarden((s) => s.vineOptions);
  const seedName = useGarden((s) => s.seedName);
  const editing = useGarden((s) => s.editing);
  const sel = useGarden((s) => s.vines.find((v) => v.id === s.selVine));
  const g = useGarden.getState();
  const o = editing && sel ? sel.options : draw;
  if (!shown) return null;
  const set = (patch: Partial<typeof o>) => {
    if (editing && sel) g.updateVine(sel.id, { options: { ...sel.options, ...patch } });
    else useGarden.setState((s) => ({ vineOptions: { ...s.vineOptions, ...patch } }));
  };
  // Seeds | Vines: which settings the Plant panel shows (the dock has room for one); the brush does both either way
  const tabs = (
    <div className="pl-shape-row">
      <button type="button" className={open ? "" : "on"} onClick={() => { onOpen(false); useGarden.setState({ editing: false, selVine: null }); }}>Seeds</button>
      <button type="button" className={open ? "on" : ""} onClick={() => onOpen(true)}>Vines</button>
    </div>
  );
  if (!open) return <div className="pl-float pl-shape pl-plant-tabs">{tabs}</div>;
  return (
    <div className="pl-float pl-shape">
      {tabs}
      <ModeSwitch add="Plant" edit="Edit vines" />
      {!editing && <p>Start a stroke on a shape: the brush snaps to it and {seedName} grows along it as a vine.</p>}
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
          <button type="button" onClick={() => g.updateVine(sel.id, { spec: useGarden.getState().seed })}>Use {seedName}</button>
          <button type="button" onClick={() => g.removeVine(sel.id)}>Delete vine</button>
        </div>
      )}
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
    sun: { title: "Sun brush", hint: "Brush a plant: it turns to the light and glows, its petals open and its colors warm. Sun it often and it flowers more, bigger and brighter, facing the sun. Shade takes it back. Tall plants shade the ground behind them (grey).", words: ["More sun", "Shade"], clear: "sun" },
    water: { title: "Water brush", hint: "Brush a plant: it stands up and its leaves lift and spread. Water it often and it grows bigger: taller, thicker, more branches, new leaves and buds. Drier takes it back. Channel: a groove the water runs along.", words: ["Wetter", "Drier"], clear: "water" },
    // Nutrients (Ecosystem design §3 / §7 Fertilize, 2026-12-10)
    nutr: { title: "Feed", hint: "Rich soil grows more and bigger flowers; plants use it up. Fallen plants left to rot feed it back, swept beds grow poor.", words: ["Fertilize", "Deplete"], clear: "soil" },
  }[which];
  return (
    <div className="pl-float pl-shape">
      <h2>{t.title}</h2>
      <p>{t.hint}</p>
      <div className="pl-shape-row pl-wrap">
        <button type="button" className={sign > 0 && !chan ? "on" : ""} onClick={() => g.setBrush({ sign: 1, mode: which })}>{t.words[0]}</button>
        <button type="button" className={sign < 0 && !chan ? "on" : ""} onClick={() => g.setBrush({ sign: -1, mode: which })}>{t.words[1]}</button>
        {/* Irrigate (Ecosystem design §7): draw channels that guide the water; Rub out takes them away */}
        {which === "water" && <button type="button" className={chan && sign > 0 ? "on" : ""} onClick={() => g.setBrush({ sign: 1, mode: "irrigate" })}>Channel</button>}
        {which === "water" && chan && <button type="button" className={sign < 0 ? "on" : ""} onClick={() => g.setBrush({ sign: -1, mode: "irrigate" })}>Rub out</button>}
      </div>
      <Slider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      <Slider label="Strength" value={brush.strength ?? 0.5} min={0.05} max={1} step={0.05} onChange={(strength) => g.setBrush({ strength })} format={pct} />
      <div className="pl-shape-row pl-wrap">
        <button type="button" onClick={() => g.clearField(which)}>Clear {t.clear}</button>
        {which === "water" && <button type="button" onClick={() => g.clearField("chan")}>Clear channels</button>}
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
      <h2>Wind brush</h2>
      <p>Drag over plants: they sway, turn and lean the way you draw. Wind them often and their stems bend that way for good, and their seed flies further downwind.</p>
      <div className="pl-shape-row">
        <button type="button" className={sign > 0 ? "on" : ""} onClick={() => g.setBrush({ sign: 1 })}>Blow</button>
        <button type="button" className={sign < 0 ? "on" : ""} onClick={() => g.setBrush({ sign: -1 })}>Calm</button>
      </div>
      <Slider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
      {sign > 0 && <Slider label="Strength" value={brush.strength ?? 0.5} min={0.05} max={1} step={0.05} onChange={(strength) => g.setBrush({ strength })} format={pct} />}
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

/** Shape 形状 (prototype, garden/ShapeView.tsx): draw a volume out of spheres, then grow the seed through it. */
function ShapePanel() {
  const n = useGarden((s) => s.draft.length);
  const shapes = useGarden((s) => s.shapes.length);
  const seedName = useGarden((s) => s.seedName);
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  return (
    <div className="pl-float pl-shape">
      <h2>Fill</h2>
      <p>Click the ground to place a sphere, click a sphere to stack on it. Then grow {seedName} through the volume.</p>
      <Slider label="Size" value={brush.radius} min={0.2} max={1.5} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${(v * 0.5).toFixed(2)} m`} />
      <div className="pl-shape-row">
        <button type="button" disabled={!n} onClick={() => g.undoBlob()}>Undo</button>
        <button type="button" disabled={!n} onClick={() => g.clearDraft()}>Clear</button>
        <button type="button" className="on" disabled={!n} onClick={() => g.growShape()}>Grow</button>
      </div>
      <p>{n} spheres · {shapes} grown</p>
      {shapes > 0 && <button type="button" onClick={() => useGarden.setState({ shapes: useGarden.getState().shapes.slice(0, -1) })}>Remove last grown</button>}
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
    const g = useGarden.getState();
    useGarden.setState({ plants: [], kinds: {}, kindMeta: {}, selected: [], shapes: [], draft: [], props: [], vines: [], field: { ...emptyField(), v: g.field.v + 1 }, day: g.day });
    setAsking(false);
  };
  return (
    <button type="button" className={asking ? "pl-clear-all asking" : "pl-clear-all"} disabled={!count} onClick={click}
      title="Remove every plant from the garden 清除花园里所有的植物">
      {asking ? "Sure?" : "Clear all"}
    </button>
  );
}
const TOOL_BRUSH: Record<Tool, BrushMode> = { plant: "sow", select: "select", clean: "erase", thin: "thin", prune: "prune", shape: "shape", sun: "sun", water: "water", nutr: "nutr", wind: "wind", prop: "prop", vine: "vine" };

/** Your plants (owner, 2026-12-09): a drawer like the editor's Classification, pulled up from just above the timeline
 *  by its tab. It holds a thumbnail of each of the player's flowers; clicking one puts it in hand and picks the Plant
 *  tool, so the next drag sows it. ✎ edits a flower, the last tile makes a new one. */
function YourPlants({ open, onToggle, onPick }: { open: boolean; onToggle: () => void; onPick: () => void }) {
  const flowers = usePlay((s) => s.flowers);
  const seedId = useGarden((s) => s.seedId);
  const mixList = useGarden((s) => s.mix);
  const mixIds = useMemo(() => mixList.map((m) => m.id), [mixList]);
  // the key changes when a flower is edited, so its picture is made again
  const items = useMemo(() => flowers.map((f) => ({ key: `${f.id}:${JSON.stringify(f.spec).length}`, name: f.name, spec: f.spec, f })), [flowers]);
  const { thumb, baker } = usePlantThumbs(items);
  // something in hand on arrival: the first flower
  useEffect(() => {
    if (!useGarden.getState().seedId && flowers[0]) useGarden.getState().setSeed(flowers[0].spec, flowers[0].name, flowers[0].id);
  }, [flowers]);
  return (
    <div className={open ? "pl-plants open" : "pl-plants"}>
      <div className="pl-plants-body" aria-hidden={!open}>
        <div className="ed-class-row" onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
          {items.map(({ key, f }) => {
            const url = thumb(key);
            return (
              <span key={f.id} className={seedId === f.id ? "pl-plant on" : mixIds.includes(f.id) ? "pl-plant on mixed" : "pl-plant"}>
                <button type="button" tabIndex={open ? 0 : -1} title={`${f.name} (Shift-click to mix)`}
                  onClick={(e) => {
                    // Shift: add to / take from the mix sown with the flower in hand (Cottage planting)
                    if (e.shiftKey && useGarden.getState().seedId) useGarden.getState().toggleMix(f.spec, f.name, f.id);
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
      <button type="button" className="pl-plants-tab" aria-expanded={open} onClick={onToggle}>Your plants</button>
      {baker}
    </div>
  );
}

/** Brush panel (bottom right, owner 2026-12-09, after a paint app's brush box): a preview of the brush (its circle to
 *  scale, the seeds of one dab as dots) beside Size and Seeds, each with its value and a reset. Shown while a brush
 *  tool (Plant, Clean) is picked; Clean has no seeds, so that row is greyed out. */
const BRUSH_DEFAULT = { radius: 0.6, density: 3, spread: 1 };
const R_MIN = 0.15, R_MAX = 2;
function BrushPanel({ sow }: { sow: boolean }) {
  const brush = useGarden((s) => s.brush);
  const water = useGarden((s) => s.env.water);
  const setBrush = useGarden((s) => s.setBrush);
  const mix = useGarden((s) => s.mix.length);
  // the plant cap (gardenStore MAX_PLANTS) counts plants standing now and seeds still to come up, like sow does
  const count = useGarden((s) => s.plants.filter((p) => isAlive(s, p, s.day) || p.sowDay > s.day).length);
  const planning = sow && (brush.how ?? "brush") !== "brush"; // Area / Rows
  const r = 14 + ((brush.radius - R_MIN) / (R_MAX - R_MIN)) * 30; // preview circle, px in a 96 px box
  const dots = sow ? Array.from({ length: brush.density }, (_, i) => {
    const a = i * 2.39996, d = r * 0.75 * Math.sqrt((i + 0.5) / brush.density); // golden-angle spread
    return [48 + Math.cos(a) * d, 48 + Math.sin(a) * d];
  }) : [];
  const row = (label: string, value: number, min: number, max: number, step: number, text: string, key: "radius" | "density" | "spread", off = false) => (
    <div className={off ? "pl-brush-row off" : "pl-brush-row"}>
      <span>{label}</span>
      <button type="button" title="Reset" disabled={off || value === BRUSH_DEFAULT[key]} onClick={() => setBrush({ [key]: BRUSH_DEFAULT[key] })}>↺</button>
      <output>{off ? "" : text}</output>
      <input type="range" min={min} max={max} step={step} value={value} disabled={off} aria-label={label}
        onChange={(e) => setBrush({ [key]: Number(e.target.value) })} />
    </div>
  );
  return (
    <div className="pl-brush">
      <svg viewBox="0 0 96 96" width={96} height={96} aria-hidden="true">
        <line x1={48} y1={48 - r - 6} x2={48} y2={48 + r + 6} />
        <line x1={48 - r - 6} y1={48} x2={48 + r + 6} y2={48} />
        <circle cx={48} cy={48} r={r} className="ring" />
        {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={2.5} className="seed" />)}
      </svg>
      <div className="pl-brush-rows">
        {/* How it plants (2026-12-11, garden/plantPlan.ts): a brush of seeds, a drawn Area filled, or Rows dragged out */}
        {sow && (
          <div className="pl-brush-opts">
            <span>Plant by</span>
            {([["brush", "Brush"], ["area", "Area"], ["rows", "Rows"]] as const).map(([v, label]) => (
              <button key={v} type="button" className={(brush.how ?? "brush") === v ? "on" : ""} onClick={() => setBrush({ how: v })}>{label}</button>
            ))}
          </div>
        )}
        {sow && planning && (
          <div className="pl-brush-opts">
            <span>Spacing</span>
            {([[0.8, "Tight"], [1.2, "Even"], [1.8, "Wide"]] as const).map(([v, label]) => (
              <button key={v} type="button" className={(brush.space ?? 1.2) === v ? "on" : ""} onClick={() => setBrush({ space: v })}>{label}</button>
            ))}
          </div>
        )}
        {sow && planning && <p className="pl-brush-count">{brush.how === "area" ? "Draw round a patch of ground: it fills with plants when you let go." : "Drag a rectangle: it is planted in straight rows along its long side. Mixing plants? Each row takes the next one."} Planted grown, every one comes up.</p>}
        {row("Size", brush.radius, R_MIN, R_MAX, 0.05, `${brush.radius.toFixed(2)} m`, "radius", planning)}
        {row("Seeds", brush.density, 1, 10, 1, String(brush.density), "density", !sow || planning)}
        {/* 100% = the default staggered start; 0 = everything sown comes up at the same time */}
        {row("Spread", brush.spread ?? 1, 0, 1, 0.05, (brush.spread ?? 1) === 0 ? "Together" : pct(brush.spread ?? 1), "spread", !sow)}
        {!sow && <p className="pl-brush-count">Sweeps away fallen leaves and stems, and pulls up what grows here.</p>}
        {/* Formal planting: one seed lands exactly where you click; Grid snaps it, Mirror repeats it left ↔ right */}
        {sow && !planning && (
          <div className="pl-brush-opts">
            <span>{brush.density === 1 ? "Exact" : "Grid"}</span>
            {[0, 0.5, 1].map((g) => (
              <button key={g} type="button" className={(brush.grid ?? 0) === g ? "on" : ""}
                onClick={() => setBrush({ grid: g, ...(g > 0 ? { density: 1 } : {}) })}>{g ? `${g} m` : "Free"}</button>
            ))}
            <button type="button" className={brush.mirror ? "on" : ""} onClick={() => setBrush({ mirror: !brush.mirror })}>Mirror</button>
          </div>
        )}
        {sow && <p className="pl-brush-count">{mix > 0 ? `Mixing ${mix + 1} plants. ` : "Shift-click more in Your plants to mix them. "}{planning ? "" : <>About {Math.round(sproutChance(water) * 10)} in 10 seeds come up here.</>}</p>}
        {sow && <p className={count >= MAX_PLANTS ? "pl-brush-count full" : "pl-brush-count"}>Plants {count} / {MAX_PLANTS}{count >= MAX_PLANTS ? " · Garden full" : ""}</p>}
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
  const bloomOnly = useGarden((s) => s.bloomOnly);
  const styleSun = useGarden((s) => s.styleSun);
  const canDie = useGarden((s) => s.canDie);
  const seedling = useReveal((s) => s.seedling);
  return (
    <>
      <h2>Scene</h2>
      <Choice label="Plants can die" value={canDie ? "on" : "off"} onChange={(v) => useGarden.setState({ canDie: v === "on" })}
        options={[{ value: "on", label: "On" }, { value: "off", label: "Off" }]} />
      <p>{canDie ? "Plants left too long in the dark, dry, wet, hungry, crowded or windswept wilt and die. Fix the cause in time and they recover." : "Bad conditions still shape plants, but none die of them."}</p>
      <Choice label="Styling shows" value={styleSun && bloomOnly ? "sun" : bloomOnly ? "bloom" : "always"} onChange={(v) => useGarden.setState({ bloomOnly: v !== "always", styleSun: v === "sun" })}
        options={[{ value: "sun", label: "With sun" }, { value: "bloom", label: "With life" }, { value: "always", label: "Always" }]} />
      <p>{styleSun && bloomOnly ? "Plants start plain. Sun brings out their Styling, flower first, then leaves and stem: half sun gives styled flowers on a plain plant, full sun the whole look. Still by life stage." : bloomOnly ? "Plants show their Styling by life stage: none as a seed, a little as they grow, half in bud, all of it in flower, less as they fruit and fade." : "Plants wear their Styling all their life."}</p>
      <Choice label="Seeds come up" value={seedling ? "small" : "grown"} onChange={(v) => setSeedlingOnly(v === "small")}
        options={[{ value: "small", label: "As seedlings" }, { value: "grown", label: "Grown" }]} />
      <p>{seedling ? "Seeds come up as seedlings and Your plants shows them small: grow them with sun, water and Let it grow to see what they become." : "Seeds come up grown, in bloom, and Your plants shows them grown."}</p>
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
      <h2>Thin</h2>
      <p>Drag over a crowded patch to pull the weakest seedlings. The ones left get room and grow stronger, with bigger flowers. Pulled ones lie on the ground until you Clean.</p>
      <Slider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
    </div>
  );
}

/** Prune 修剪 (Ecosystem design §7, 2026-12-10): drag over plants that are budding, flowering or going over; they are
 *  cut back to a leafy plant, regrow, flower again and live that much longer, each time a little bushier and lower.
 *  Up to MAX_PRUNES times a plant. */
function PrunePanel() {
  const brush = useGarden((s) => s.brush);
  const g = useGarden.getState();
  return (
    <div className="pl-float pl-tool-panel">
      <h2>Prune</h2>
      <p>Drag over plants in bud, in flower or going over to cut them back. They regrow bushier and flower again, and live longer. A plant takes {MAX_PRUNES} cuts.</p>
      <Slider label="Size" value={brush.radius} min={0.2} max={2} step={0.05} onChange={(radius) => g.setBrush({ radius })} format={(v) => `${v.toFixed(2)} m`} />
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
  if (!ids.length) return <div className="pl-float pl-tool-panel"><h2>Select</h2></div>;
  const actions = (
    <div className="pl-chips">
      <button type="button" className="pl-chip" onClick={() => useGarden.getState().removePlants(ids)}>Remove</button>
      <button type="button" className="pl-chip" onClick={() => useGarden.getState().select([])}>✕</button>
    </div>
  );
  if (!p || !kind) return <div className="pl-float pl-tool-panel pl-editor"><h2>{ids.length} plants</h2>{actions}</div>;
  const info = kindInfo(kind, env);
  const fam = CLASS_BY_ID[needsInfo(kind).classId];
  return (
    <div className="pl-float pl-tool-panel pl-editor">
      <h2>{meta?.name ?? "Plant"}</h2>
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
      <h2>Species</h2>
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
          <div className="pl-recipes">
            {STARTERS.slice(0, 12).map((r, i) => (
              <RecipeTile key={i} r={r} onClick={() => allParts((p) => ({ ...p, color: r.a.color, material: r.a.material, mix: r.mix }))} />
            ))}
          </div>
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
      <h2>Light</h2>
      <Choice label="Light" value={light.mode} onChange={(mode) => setLight({ mode })} options={[{ value: "soft", label: "Soft" }, { value: "cinema", label: "Cinema" }]} />
      <Slider label="Environment" value={light.env} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(env) => setLight({ env })} />
      {light.mode === "cinema" && <Slider label="Darkness" value={light.dark} min={0} max={1} step={0.01} format={pct} onChange={(dark) => setLight({ dark })} />}
    </div>
  );
}

/** Time 时间 (owner, 2026-12-09: "the user chooses when the timeline plays and adjusts its speed"; it took Filter's
 *  place on the right): Play / Pause and how fast garden time runs while playing, from real time up to a month a
 *  second. The timeline itself never starts by itself. */
// Speed slider (owner, 2026-12-09: "make speed a slider"): log scale from real time to a month a second, so
// each step of the slider multiplies the speed by the same amount. The far left snaps to exactly real time.
const LOG_MIN = Math.log10(REAL_SPEED), LOG_MAX = Math.log10(30);
const speedText = (v: number) => {
  if (v <= REAL_SPEED * 1.001) return "Real time";
  const perSec = [[30, "month"], [7, "week"], [1, "day"], [1 / 24, "hour"], [1 / 1440, "min"]] as const;
  for (const [d, unit] of perSec) if (v >= d * 0.999) return `${+(v / d).toFixed(v / d < 10 ? 1 : 0)} ${unit}/s`;
  return `${+(v * 86_400).toFixed(1)} s/s`;
};
/** Time-lapse 一生 (owner, 2026-12-09): back to the first sowing, then the plants' whole lives in LAPSE_SECONDS;
 *  it stops at the end and the speed goes back to what it was. Pause, a speed change or moving the timeline ends it.
 *  Paced so the living time takes 90 % of it and the dying goes by quickly (gardenStore lapsePace). */
const LAPSE_SECONDS = 30;
const lapse = { from: 0, to: 0, speed: 0, on: false, pace: [] as number[] };
function TimeLapse() {
  const day = useGarden((s) => s.day);
  const playing = useGarden((s) => s.playing);
  const [on, setOn] = useState(lapse.on);
  useEffect(() => {
    if (!lapse.on) return;
    const end = () => { lapse.on = false; setOn(false); };
    if (day >= lapse.to) { useGarden.setState({ playing: false, speed: lapse.speed }); end(); }
    else if (!playing) { useGarden.setState({ speed: lapse.speed }); end(); }
    else {
      const i = Math.min(lapse.pace.length - 1, Math.max(0, Math.floor(((day - lapse.from) / (lapse.to - lapse.from)) * lapse.pace.length)));
      const v = lapse.pace[i];
      if (v && Math.abs(v - useGarden.getState().speed) > 1e-9) useGarden.setState({ speed: v });
    }
  }, [day, playing]);
  const start = () => {
    const g = useGarden.getState();
    const span = lifeSpan(g);
    if (!span) return;
    if (!lapse.on) lapse.speed = g.speed;
    lapse.from = span.from;
    lapse.to = span.to;
    lapse.pace = lapsePace(g, span, LAPSE_SECONDS).map((v) => Math.max(REAL_SPEED, v));
    lapse.on = true;
    setOn(true);
    g.setDay(span.from);
    useGarden.setState({ speed: lapse.pace[0], playing: true });
  };
  const has = useGarden((s) => s.plants.length > 0);
  return (
    <button type="button" className={on ? "pl-lapse on" : "pl-lapse"} disabled={!has} onClick={start}
      title={`Play the plants' whole lives, from the first sowing, in ${LAPSE_SECONDS} s`}>
      {on ? `Time-lapse · ${Math.max(0, Math.round(lapse.to - day))} days to go` : "▶ Time-lapse: their whole life"}
    </button>
  );
}

function TimePanel() {
  const playing = useGarden((s) => s.playing);
  const speed = useGarden((s) => s.speed);
  const { setPlaying, setSpeed } = useGarden.getState();
  const pos = Math.min(LOG_MAX, Math.max(LOG_MIN, Math.log10(speed)));
  return (
    <div className="pl-editor">
      <h2>Time</h2>
      <TimeLapse />
      <Choice label="Timeline" value={playing ? "play" : "pause"} onChange={(v) => setPlaying(v === "play")}
        options={[{ value: "pause", label: "❚❚ Pause" }, { value: "play", label: "▶ Play" }]} />
      <Slider label="Speed" value={pos} min={LOG_MIN} max={LOG_MAX} step={(LOG_MAX - LOG_MIN) / 200}
        format={(p) => speedText(10 ** p)} onChange={(p) => { lapse.on = false; setSpeed(p <= LOG_MIN + 1e-6 ? REAL_SPEED : 10 ** p); }} />
    </div>
  );
}

type Side = "species" | "scene" | "light" | "time";

/** Bottom timeline: the garden's days; drag or scroll to skip ahead or go back. It stays where it is put: no
 *  playing on by itself (owner, 2026-12-09). */
function GardenTimeline() {
  const day = useGarden((s) => s.day);
  const end = useGarden((s) => timelineEnd(s, 120));
  const { setDay } = useGarden.getState();
  return <TickTimeline value={day} max={end} step={0.25} label={`Day ${Math.floor(day)}`} onChange={setDay} />;
}

export function Botanical() {
  // Plant is picked on arrival, so the brush panel shows right away (owner, 2026-12-09); the flower in hand comes
  // from the Your plants drawer. Clicking a tool picks it; clicking it again puts it down.
  const [tool, setTool] = useState<Tool | null>("plant");
  // Plant panel: the vine settings in place of the seed brush (only once there are shapes or vines)
  const [vineTabOn, setVineTab] = useState(false);
  const vineTab = useGarden((s) => vineTabOn && (s.props.length > 0 || s.vines.length > 0));
  const [plantsOpen, setPlantsOpen] = useState(false);
  const [side, setSide] = useState<Side | null>(null);
  // The timeline doesn't start playing by itself (owner, 2026-12-09): the garden opens paused at its day. Its speed
  // is real time, for whenever it does play; the Digital Garden's own speed comes back on leaving.
  useEffect(() => {
    startGardenSave();
    const g = useGarden.getState();
    const before = g.speed;
    g.setSpeed(REAL_SPEED);
    g.setPlaying(false);
    return () => { useGarden.getState().setSpeed(before); useGarden.getState().setPlaying(false); };
  }, []);
  useEffect(() => {
    useGarden.getState().setBrush({ mode: tool ? TOOL_BRUSH[tool] : "look" });
    useGarden.setState({ editing: false, selProp: null, selVine: null });
    setVineTab(false);
    if (tool !== "select") useGarden.getState().select([]);
  }, [tool]);
  const sides = useMemo(() => [
    { id: "species" as const, label: "Species" },
    { id: "scene" as const, label: "Scene" },
    { id: "light" as const, label: "Light" },
    { id: "time" as const, label: "Time" },
  ], []);
  // White background, day light at any hour (owner, 2026-12-09): the real-time sun and dark night are off for now
  // (GardenView realSun), so the panels stay light too.
  const dark = false;
  // Set up, then let it grow (GrowRun.tsx): while a run is on, the tools wait
  const growing = useGrowing();
  return (
    <div className={["pl-screen garden", dark ? "dark" : "", growing ? "growing" : "", side || vineTab || tool === "prop" || tool === "sun" || tool === "water" || tool === "nutr" || tool === "wind" ? "docked" : ""].filter(Boolean).join(" ")}>
      <div className="pl-stage">
        <GardenView>
          <ViewBridge />
        </GardenView>
        <div className="pl-axes"><AxisTile /><ViewSwitch auto={tool === "sun" || tool === "water" || tool === "nutr" || tool === "wind"} /><ShapesToggle /></div>
        <Clock />
        <Weather />
        <nav className="pl-tools">
          {(["plant", "thin", "prune", "select", "clean", "sun", "water", "nutr", "wind", "prop", "shape"] as const).map((t) => (
            <button key={t} type="button" className={tool === t ? "on" : ""} aria-pressed={tool === t} onClick={() => setTool(tool === t ? null : t)}>
              {{ plant: "Plant", thin: "Thin", prune: "Prune", select: "Select", clean: "Clean", sun: "Sun", water: "Water", nutr: "Feed", wind: "Wind", prop: "Shape", vine: "Vine", shape: "Fill" }[t]}
            </button>
          ))}
          <ClearAllButton />
        </nav>
        <nav className="pl-tools right">
          {sides.map((s) => (
            <button key={s.id} type="button" className={side === s.id ? "on" : ""} onClick={() => setSide(side === s.id ? null : s.id)}>{s.label}</button>
          ))}
        </nav>
        {/* Every panel the garden opens sits bottom right, where the brush panel is (owner, 2026-12-09): the side
            panel (Species / Scene / Light / Time) stacked over the tool's panel (brush or Select). */}
        <div className="pl-dock">
          {side && (
            <div className="pl-float pl-side-panel">
              {side === "species" && <SpeciesPanel />}
              {side === "light" && <LightPanel />}
              {side === "scene" && <ScenePanel />}
              {side === "time" && <TimePanel />}
            </div>
          )}
          {tool === "select" && <Inspector />}
          {tool === "plant" && <VinePanel open={vineTab} onOpen={setVineTab} />}
          {(tool === "clean" || (tool === "plant" && !vineTab)) && <BrushPanel sow={tool === "plant"} />}
          {tool === "thin" && <ThinPanel />}
          {tool === "prune" && <PrunePanel />}
          {tool === "shape" && <ShapePanel />}
          {(tool === "sun" || tool === "water" || tool === "nutr") && <EnvBrushPanel which={tool} />}
          {tool === "wind" && <WindBrushPanel />}
          {tool === "prop" && <PropPanel />}
        </div>
        <YourPlants open={plantsOpen} onToggle={() => setPlantsOpen(!plantsOpen)} onPick={() => setTool("plant")} />
        <GrowBar onStart={() => { setTool(null); setSide(null); setPlantsOpen(false); }} />
        <button type="button" className="pl-pill back" onClick={() => usePlay.getState().go("construct")}>← Construct</button>
        <Tip id="garden" text="Set up the garden: sow your flowers, shape the ground's sun, water and soil, add shapes. Then pick a span and Let it grow, and see the picture it makes." />
      </div>
      <GardenTimeline />
    </div>
  );
}
