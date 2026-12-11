// Digital Garden 数字花园 state (zustand): the seed in hand, the plants sown on the ground, the garden clock and
// the global environment (sun 阳光 / irrigation 灌溉 / wind 风).
//
// Sowing snapshots the seed into a "kind" (one PlantSpec shared by every plant sown from it), so editing the seed
// afterwards only changes what is sown next. Each kind's family, needs and timing are worked out once per
// environment (kindInfo, cached): its lifespan in this garden = the family's life × how well the garden fits it
// (plant/environment.ts). Plants past their life + decline are hidden but kept, so the Time slider can jump back
// (and forward) to any day: plants show if they were sown by then and not yet gone.
import { create } from "zustand";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PlantSpec } from "../plant/spec";
import { bigCrown, CLASSES, classify, needsOf, type ClassId, type PlantNeeds } from "../plant/taxonomy";
import { CLASS_TIMING, cycleDays } from "../plant/growth";
import { crowdLook, ENV_DEFAULT, fitOf, genesOf, lookOf, nutrientLook, rangeFit, timingIn, variedTiming, windFit, type Environment, type Fit } from "../plant/environment";
import type { GrowthTiming } from "../plant/spec";
import type { Blob } from "./colonize";
import { emptyField, paintChannel, paintField, paintWind, sampleField, sampleRoots, spreadWater, windAt, type EnvField } from "./envField";
import { DRAW_STEP, hostOf, pathProp, strokeFrame, type GardenProp, type PropType } from "./props";
import { VINE_DEFAULT, type VineOptions } from "./vine";
import { VINE_DAYS } from "../plant/vineLayout";
import { rootsOf, spreadOf } from "../plant/roots";
import { addCare, careLook, careSeed, careStep, pulse, type Care } from "./care";
import { responseOf } from "../plant/response";

export interface GardenPlant {
  id: number;
  kind: string;
  x: number;
  z: number;
  rot: number;
  scale: number;
  sowDay: number;
  /** Age (days) at which its decline began, once it has: a harsher garden later can't undo or skip it. */
  cut?: number;
  /** Day it was pulled with Thin: it ends there and lies on the ground as litter (care as the picture, layer 2). */
  pulled?: number;
  /** A seed that won't come up (sproutChance, rolled when sown): it lies in the ground until its germination time
   *  in Grow, then is gone without remains (owner, 2026-12-11: every way of sowing, one germination chance). */
  dud?: boolean;
  /** Day its remains were cleaned away with Clean; until then a dead plant lies on the ground as litter. */
  cleared?: number;
  /** It has dropped its seed (self-sowing, care as the picture, layer 2), so it does it only once. */
  sowed?: boolean;
  /** What killed it, when bad conditions did (P0.3 Survival & Damage): its worst stress cause that day. */
  died?: StressCause;
  /** Times it was cut back with Prune (Ecosystem design §7, 2026-12-10): each makes it bushier and a little lower. */
  pruned?: number;
  /** Branches snapped off by strong wind (2026-12-11, irreversible): they don't grow back. */
  broken?: number;
  /** Share of its leaves blown off by strong wind (0 – STRIP_MOST, 2026-12-11); they grow back slowly. */
  stripped?: number;
  /** Came up from a neighbour's dropped seed, not sown by the player. */
  wild?: boolean;
  /** When it was sown by hand (ms): it grows in on screen over a few seconds (GardenView), as a drawn vine does. */
  born?: number;
  /** Sun, Water and Wind it has been given with the brushes (care.ts): shapes it for good. */
  care?: Care;
  /** Its start is already staggered (sown since 2026-12-09, or spread out once on load; play/gardenSave.ts). */
  staggered?: boolean;
}

export type BrushMode = "sow" | "erase" | "thin" | "prune" | "look" | "select" | "shape" | "sun" | "water" | "irrigate" | "nutr" | "wind" | "prop" | "vine";

/** A vine (owner, 2026-12-09): a Construct plant grown along a stroke painted on the shapes (garden/vine.ts). */
export interface GardenVine {
  id: number;
  spec: PlantSpec;
  stroke: number[]; // x, y, z, nx, ny, nz per sample: garden space, or the host shape's own frame (1 = its size)
  /** The shape it was drawn on: it moves and turns with it (props.ts). */
  host?: number;
  /** When it was drawn (Date.now()): it grows in by itself for a few seconds (VineView GROW_IN). */
  born?: number;
  sowDay: number;
  seed: number;
  options: VineOptions;
}

/** Shape 形状 (prototype, owner 2026-12-09, docs/GROWTH_TOOL_RESEARCH.md idea 2): a volume drawn as spheres, filled
 *  by one plant grown with space colonization (colonize.ts). `spec` = the flower it was grown with (leaves, petals). */
export interface GardenShape {
  id: number;
  spec: PlantSpec;
  blobs: Blob[];
  sowDay: number;
  seed: number;
}
/** Garden days a shape takes to fill its volume. */
export const SHAPE_DAYS = 60;
export interface Brush {
  mode: BrushMode;
  radius: number; // m
  density: number; // seeds per dab
  spread: number; // 0 – 1, how staggered the start is (1 = the default stagger, 0 = everything comes up at once)
  /** Plant brush, Formal planting (2026-12-10): with Seeds = 1 the seed lands exactly under the pointer; `grid` (m,
   *  0 = off) snaps it to a grid; `mirror` sows the same again mirrored left ↔ right across the bed's centre line. */
  grid?: number;
  mirror?: boolean;
  /** Plant tool, how it plants (plantPlan.ts, 2026-12-11): a brush of seeds, a drawn Area filled, or Rows dragged out. */
  how?: "brush" | "area" | "rows";
  /** Area / Rows: × the plant's own spacing (Tight 0.8, Even 1.2, Wide 1.8). */
  space?: number;
  /** Sun / Water brushes: how much one dab adds (0 – 1 → up to ±12 per dab) and whether it adds or takes away. */
  strength?: number;
  sign?: 1 | -1;
}

/** Digital Garden Light 光影: soft 柔光 (white daylight) or cinema 电影光 ("stage 3", scene/SceneLights.tsx). */
export interface GardenLight {
  mode: "soft" | "cinema";
  dark: number; // 0 – 1, how dark the shadow side gets
  warm: number; // 0 – 1, warm key / cool fill contrast
  env: number; // 0 – 2, Environment 环境光: × the room light from all around (1 = default)
}

/** Plant cap (owner, 2026-12-09: a square bed with a limit, to keep memory bounded; was no cap since 2026-12-08).
 * Counts plants standing now and seeds still to come up; sowing stops when the garden is full. */
export const MAX_PLANTS = 150;

/** Who a sown kind (= a species in the player garden) came from: its name and the player's flower id, if any. */
export interface KindMeta {
  name: string;
  flowerId?: string;
}

interface GardenState {
  seed: PlantSpec;
  seedName: string;
  /** Mixed sowing (Cottage planting, 2026-12-10): Shift-picked flowers sown at random together with the seed. */
  mix: { spec: PlantSpec; name: string; id?: string }[];
  toggleMix: (spec: PlantSpec, name: string, id?: string) => void;
  /** The player's flower the seed came from (player site, src/play/); missing for family presets. */
  seedId?: string;
  kinds: Record<string, PlantSpec>;
  kindMeta: Record<string, KindMeta>;
  /** Player garden: the plants picked with the Select tool (painted over with its brush). */
  selected: number[];
  plants: GardenPlant[];
  day: number;
  playing: boolean;
  /** Shapes (props) hidden from view (owner, 2026-12-10): the vines grown on them stay, as if on nothing. Not saved. */
  hideShapes: boolean;
  speed: number; // garden days per second
  afterJump: "play" | "stay"; // after jumping to a day: keep playing from there, or stay paused
  env: Environment;
  brush: Brush;
  /** Grown shapes, and the volume being drawn (not grown yet). */
  shapes: GardenShape[];
  draft: Blob[];
  /** Shapes for vines to climb, and the vines. */
  props: GardenProp[];
  vines: GardenVine[];
  propType: PropType;
  propSize: number;
  vineOptions: VineOptions;
  addProp: (x: number, y: number, z: number) => void;
  /** Draw (Shape tool, 2026-12-10): the stroke being drawn (garden x, y, z of the surface under the pointer), the
   *  tube's radius and arch height; `endDraw` turns the stroke into a tube shape. */
  drawing: number[] | null;
  tubeThick: number;
  tubeRise: number;
  drawAt: (x: number, y: number, z: number) => void;
  endDraw: () => void;
  /** Editing (Shape and Vine tools): Edit picks an existing one instead of adding; the picked one. */
  editing: boolean;
  selProp: number | null;
  selVine: number | null;
  updateProp: (id: number, patch: Partial<GardenProp>) => void;
  updateVine: (id: number, patch: Partial<GardenVine>) => void;
  removeProp: (id: number) => void;
  removeVine: (id: number) => void;
  /** `live`: drawn as the pen moves (2026-12-10), already grown, then extended by `extendVine`; returns its id. */
  addVine: (stroke: number[], live?: boolean) => number;
  /** The stroke of a vine being drawn, grown longer (garden space; kept in its shape's frame). */
  extendVine: (id: number, stroke: number[]) => void;
  /** Local sun and water painted with the brushes (envField.ts), added to the global ones. */
  field: EnvField;
  paintEnv: (x: number, z: number) => void;
  /** Wind Brush: a dab at (x, z) combing toward the stroke's direction (dx, dz). */
  paintWindAt: (x: number, z: number, dx: number, dz: number) => void;
  clearField: (which: "sun" | "water" | "nutr" | "wind" | "chan") => void;
  addBlob: (b: Blob) => void;
  undoBlob: () => void;
  clearDraft: () => void;
  /** Grow the drawn volume with the current seed. */
  growShape: () => void;
  removeShape: (id: number) => void;
  /** Light 光影 of the garden view (looks only; not part of the environment the plants live in). */
  light: GardenLight;
  setLight: (patch: Partial<GardenLight>) => void;
  /** Survival (Ecosystem design §4, 2026-12-10): each standing plant's stress 0 – 1 by id (stressStep). Kept apart
   *  from the plants so a small change doesn't redraw them. */
  stress: Record<number, number>;
  /** Damage 损伤 (owner's P0.3, 2026-12-11): each standing plant's harm 0 – 1 by id. It builds while stress stays past
   *  DAMAGE_FROM and mends slowly once conditions are good; the more of it, the likelier the plant dies each day. */
  damage: Record<number, number>;
  /** Regular watering (2026-12-10): each standing plant's steadiness 0 – 1 by id (stressStep). It builds while the
   *  water where it stands stays in its range and is lost when it goes thirsty or too wet. */
  steady: Record<number, number>;
  /** Growth memory (owner, 2026-12-11: "Environmental History → Accumulated Growth → Current Appearance"): the sun,
   *  water and wind (as a vector) each plant has grown under, by id (stressStep). It follows the conditions only
   *  while the plant is still growing (until it flowers), slowly, so its form keeps what it went through: stopping
   *  the water or turning the wind doesn't undo grown stems and leaves. GardenView shapes height, thickness, sizes,
   *  counts and lean from it; opening, droop, curl and buds follow the conditions of today. */
  grewIn: Record<number, GrewIn>;
  /** Planted areas and rows (owner, 2026-12-11: "area row 画完之后请画一个范围告知 user 这里是被 plant 过的"): the
   *  outline of every Area / Rows planting, drawn on the ground and on the Planting map. Saved. */
  plots: Plot[];
  /** Outlines shown on the ground (the Planting map keeps them either way). */
  showPlots: boolean;
  /** Scene switch "Plants can die": off = stress fades and nobody dies of it. */
  canDie: boolean;
  /** A heatwave's strength today (0 none – 1 severe; Rounds weather, 2026-12-11): sun past what a plant bears scorches it. */
  heat: number;
  /** The day's weather over the player's conditions, while growing (play/Rounds.tsx): the ecosystem steps read it,
   *  the plants' looks don't (so a spell doesn't redraw the whole garden; owner, 2026-12-11: weather unannounced). */
  weatherEnv: Environment | null;
  setSeed: (spec: PlantSpec, name: string, id?: string) => void;
  /** Change a species (kind) in place: every plant sown from it updates. */
  editKind: (kind: string, fn: (s: PlantSpec) => PlantSpec) => void;
  setKindMeta: (kind: string, meta: KindMeta) => void;
  /** Set the selection (ids). */
  select: (ids: number[]) => void;
  /** Select tool's brush: add every plant standing within the brush radius of (cx, cz). */
  selectAt: (cx: number, cz: number) => void;
  removePlants: (ids: number[]) => void;
  /** Put back a saved garden (player site, play/gardenSave.ts). */
  restore: (saved: Pick<GardenState, "kinds" | "kindMeta" | "plants" | "day" | "env">) => void;
  editSeed: (fn: (s: PlantSpec) => PlantSpec) => void;
  sow: (cx: number, cz: number) => void;
  /** Area / Rows (plantPlan.ts): a plant at each point (or row by row, a mix going one kind per row). Planted grown,
   *  every one comes up (not seeds): the shape drawn is what you get. */
  plantPoints: (rows: [number, number][][]) => number;
  addPlot: (how: "area" | "rows", outline: [number, number][], planted: number) => void;
  removePlot: (id: number) => void;
  erase: (cx: number, cz: number) => void;
  /** Thin 疏苗: pull the most crowded plant under the brush (care as the picture, layer 2). */
  thin: (cx: number, cz: number) => void;
  /** Prune 修剪: cut back the plants under the brush that are budding or past it; they regrow and flower again. */
  cutBack: (cx: number, cz: number) => void;
  clear: () => void;
  setEnv: (patch: Partial<Environment>) => void;
  setBrush: (patch: Partial<Brush>) => void;
  setPlaying: (on: boolean) => void;
  setSpeed: (v: number) => void;
  tick: (dt: number) => void;
  /** Play `days` of garden time at once, whether playing or not (Let it grow calculates ahead: play/GrowRun.tsx). */
  advance: (days: number) => void;
  setDay: (day: number) => void;
  setAfterJump: (v: "play" | "stay") => void;
}

export interface KindInfo {
  classId: ClassId;
  needs: PlantNeeds;
  fit: Fit;
  timing: GrowthTiming;
  cycle: number; // days from sowing to gone
}

const infoCache = new WeakMap<PlantSpec, { env: Environment; info: KindInfo }>();
const timingCache = new WeakMap<PlantSpec, { timing: GrowthTiming; cycle: number }>();
const needsCache = new WeakMap<PlantSpec, { classId: ClassId; needs: PlantNeeds }>();

/** Family and needs of a plant (cached per spec object). */
export function needsInfo(spec: PlantSpec): { classId: ClassId; needs: PlantNeeds } {
  let n = needsCache.get(spec);
  if (!n) {
    const matches = classify(shapesOf(spec));
    n = { classId: matches[0].cls.id, needs: needsOf(spec, matches) };
    needsCache.set(spec, n);
  }
  return n;
}

/** Family, needs and lifespan of a kind in this environment (cached per spec object and environment). */
export function kindInfo(spec: PlantSpec, env: Environment): KindInfo {
  const c = infoCache.get(spec);
  if (c && c.env === env) return c.info;
  const { classId, needs } = needsInfo(spec);
  const fit = fitOf(needs, env);
  // The environment no longer shortens a life (owner, 2026-12-09: it shapes the plants instead): every plant lives
  // its family's full garden life. The timing is kept per spec, so moving a slider doesn't change it.
  let t = timingCache.get(spec);
  if (!t) {
    const timing = timingIn(CLASS_TIMING[classId], { ...fit, life: 1 });
    timingCache.set(spec, (t = { timing, cycle: cycleDays(timing) }));
  }
  const info = { classId, needs, fit, timing: t.timing, cycle: t.cycle };
  infoCache.set(spec, { env, info });
  return info;
}

/** Room each plant needs around it: taller plants spread wider. */
// Big crown plants (palms, bananas; 2026-12-10) need room for their crown: up to 2 m, by leaf length. Others unchanged.
export const spacingOf = (spec: PlantSpec) => bigCrown(spec)
  ? Math.min(2, Math.max(0.5, spec.parts.stem.shape.length * 0.35, spec.parts.leaves.shape.size * 0.9))
  : Math.min(1.2, Math.max(0.16, spec.parts.stem.shape.length * 0.35));

let nextId = 1;
// Plant only places seeds (owner, 2026-12-11): a seed is sown today (or a few days later, Spread) and comes up in
// Grow, after its germination time. Nothing is sown already grown.
let lastSeed: PlantSpec | null = null;
let lastKind = "";

// One kind per flower (owner, 2026-12-09, instancing research B): the same flower picked again used to become a new
// kind each time (the owner's 9 flowers were 27 kinds), so plants of one flower couldn't share their geometry.
// Kinds are matched by their settings: a seed equal to a kind already in the garden is sown as that kind.
const specKeys = new WeakMap<PlantSpec, string>();
const specKey = (spec: PlantSpec) => {
  let k = specKeys.get(spec);
  if (k === undefined) specKeys.set(spec, (k = JSON.stringify(spec)));
  return k;
};
function sameKind(kinds: Record<string, PlantSpec>, spec: PlantSpec): string | undefined {
  const key = specKey(spec);
  return Object.keys(kinds).find((k) => kinds[k] === spec || specKey(kinds[k]) === key);
}
/** Merges kinds with the same settings into one (a garden saved before 2026-12-09 has duplicates). */
function mergeKinds<T extends { kind: string }>(kinds: Record<string, PlantSpec>, kindMeta: Record<string, KindMeta>, plants: T[]) {
  const first = new Map<string, string>(); // settings → kept kind
  const to: Record<string, string> = {};
  for (const k of Object.keys(kinds)) {
    const key = specKey(kinds[k]);
    if (!first.has(key)) first.set(key, k);
    to[k] = first.get(key)!;
  }
  const keep = new Set(first.values());
  return {
    kinds: Object.fromEntries(Object.entries(kinds).filter(([k]) => keep.has(k))),
    kindMeta: Object.fromEntries(Object.entries(kindMeta).filter(([k]) => keep.has(k))),
    plants: plants.map((p) => (to[p.kind] && to[p.kind] !== p.kind ? { ...p, kind: to[p.kind] } : p)),
  };
}

const START = CLASSES.find((c) => c.id === "asteraceae") ?? CLASSES[0];

export const useGarden = create<GardenState>((set, get) => ({
  seed: START.preset,
  seedName: START.zh,
  kinds: {},
  kindMeta: {},
  selected: [],
  plants: [],
  day: 0,
  hideShapes: false,
  playing: false, // the timeline waits for Play (owner, 2026-12-09: it shouldn't start playing by itself)
  speed: 10,
  afterJump: "stay",
  env: ENV_DEFAULT,
  brush: { mode: "sow", radius: 0.6, density: 3, spread: 1 },
  shapes: [],
  draft: [],
  props: [],
  vines: [],
  propType: "sphere",
  propSize: 1,
  vineOptions: VINE_DEFAULT,
  addProp: (x, y, z) => set((s) => ({ props: [...s.props, { id: Date.now() % 1e9, type: s.propType, x, y, z, size: s.propSize, rot: Math.random() * Math.PI * 2 }] })),
  drawing: null,
  tubeThick: 0.05,
  tubeRise: 0,
  drawAt: (x, y, z) =>
    set((s) => {
      const d = s.drawing;
      if (d && d.length >= 3) {
        const n = d.length;
        if (Math.hypot(x - d[n - 3], z - d[n - 1], y - d[n - 2]) < DRAW_STEP) return s;
      }
      return { drawing: d ? [...d, x, y, z] : [x, y, z] };
    }),
  endDraw: () =>
    set((s) => {
      if (!s.drawing) return s;
      const made = pathProp(s.drawing, s.tubeThick, s.tubeRise);
      return made ? { drawing: null, props: [...s.props, { ...made, id: Date.now() % 1e9 }] } : { drawing: null };
    }),
  editing: false,
  selProp: null,
  selVine: null,
  // A vine on a shape is drawn in the shape's own frame (props.ts strokeFrame), so moving it needs nothing here.
  updateProp: (id, patch) => set((s) => ({ props: s.props.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
  updateVine: (id, patch) => set((s) => ({ vines: s.vines.map((v) => (v.id === id ? { ...v, ...patch } : v)) })),
  // Deleting a shape leaves its vines where they are, in garden space.
  removeProp: (id) =>
    set((s) => ({
      vines: s.vines.map((v) => (v.host === id ? { ...v, stroke: worldStroke(v, s.props), host: undefined } : v)),
      props: s.props.filter((p) => p.id !== id),
      selProp: s.selProp === id ? null : s.selProp,
    })),
  removeVine: (id) => set((s) => ({ vines: s.vines.filter((v) => v.id !== id), selVine: s.selVine === id ? null : s.selVine })),
  addVine: (stroke, live = false) => {
    const s = get();
    const host = hostOf(stroke, s.props);
    // Sown so that it is fully grown today on the timeline (it grows in on its own right away, VineView); the
    // timeline still shows it growing when dragged back (owner, 2026-12-10: "the timeline is for when it's wanted").
    // A vine drawn live is shown grown as it is drawn (no grow-in after).
    const v: GardenVine = { id: Date.now() % 1e9, spec: s.seed, stroke: host ? strokeFrame(stroke, host, "local") : stroke, sowDay: s.day - VINE_DAYS, seed: Math.floor(Math.random() * 1e9), options: s.vineOptions };
    if (!live) v.born = Date.now();
    if (host) v.host = host.id;
    set({ vines: [...s.vines, v] });
    return v.id;
  },
  extendVine: (id, stroke) =>
    set((s) => ({
      vines: s.vines.map((v) => {
        if (v.id !== id) return v;
        const host = v.host !== undefined ? s.props.find((p) => p.id === v.host) : undefined;
        return { ...v, stroke: host ? strokeFrame(stroke, host, "local") : stroke };
      }),
    })),
  field: emptyField(),
  paintEnv: (x, z) =>
    set((s) => {
      const b = s.brush;
      // Channel (Irrigate): a narrow groove a third of the brush wide; the other side of the switch rubs it out
      if (b.mode === "irrigate") { paintChannel(s.field.chan, x, z, b.radius * 0.3, (b.sign ?? 1) * 0.6); return { field: { ...s.field, v: s.field.v + 1 } }; }
      if (b.mode !== "sun" && b.mode !== "water" && b.mode !== "nutr") return s;
      paintField(s.field[b.mode], x, z, b.radius, (b.sign ?? 1) * (b.strength ?? 0.5) * 12);
      const plants = b.mode === "nutr" ? s.plants : careUnder(s, x, z, b.mode, (b.sign ?? 1) * ((b.strength ?? 0.5) / 0.5));
      return { field: { ...s.field, v: s.field.v + 1 }, ...(plants === s.plants ? {} : { plants }) };
    }),
  paintWindAt: (x, z, dx, dz) =>
    set((s) => {
      const b = s.brush;
      // Comb: toward the stroke at the brush strength (100 % = a full Wind slider); Calm: combs it out
      paintWind(s.field, x, z, b.radius, dx, dz, (b.sign ?? 1) > 0 ? (b.strength ?? 0.5) * 100 : 0);
      const plants = (b.sign ?? 1) > 0 ? careUnder(s, x, z, "wind", (b.strength ?? 0.5) / 0.5, { x: dx, z: dz }) : s.plants;
      return { field: { ...s.field, v: s.field.v + 1 }, ...(plants === s.plants ? {} : { plants }) };
    }),
  clearField: (which) =>
    set((s) => {
      if (which === "wind") { s.field.windX.fill(0); s.field.windZ.fill(0); }
      else s.field[which].fill(0);
      return { field: { ...s.field, v: s.field.v + 1 } };
    }),
  addBlob: (b) => set((s) => ({ draft: [...s.draft, b] })),
  undoBlob: () => set((s) => ({ draft: s.draft.slice(0, -1) })),
  clearDraft: () => set({ draft: [] }),
  growShape: () =>
    set((s) => (s.draft.length ? { draft: [], shapes: [...s.shapes, { id: Date.now() % 1e9, spec: s.seed, blobs: s.draft, sowDay: s.day, seed: Math.floor(Math.random() * 1e9) }] } : s)),
  removeShape: (id) => set((s) => ({ shapes: s.shapes.filter((x) => x.id !== id) })),
  light: { mode: "soft", dark: LIGHT_DARK_DEFAULT, warm: LIGHT_WARM_DEFAULT, env: 1 },
  setLight: (patch) => set((s) => ({ light: { ...s.light, ...patch } })),
  stress: {},
  damage: {},
  steady: {},
  grewIn: {},
  plots: [],
  showPlots: true,
  canDie: true,
  heat: 0,
  weatherEnv: null,
  setSeed: (spec, name, id) => set({ seed: spec, seedName: name, seedId: id, mix: [] }),
  mix: [],
  toggleMix: (spec, name, id) =>
    set((s) => {
      if (id !== undefined && id === s.seedId) return s; // the seed is always in
      const has = s.mix.some((m) => m.id === id);
      return { mix: has ? s.mix.filter((m) => m.id !== id) : [...s.mix, { spec, name, id }] };
    }),
  editKind: (kind, fn) => set((s) => (s.kinds[kind] ? { kinds: { ...s.kinds, [kind]: fn(s.kinds[kind]) } } : s)),
  setKindMeta: (kind, meta) => set((s) => ({ kindMeta: { ...s.kindMeta, [kind]: meta } })),
  select: (ids) => set({ selected: ids }),
  selectAt: (cx, cz) =>
    set((s) => {
      const r2 = s.brush.radius ** 2;
      const add = s.plants.filter((p) => isAlive(s, p, s.day) && (p.x - cx) ** 2 + (p.z - cz) ** 2 <= r2 && !s.selected.includes(p.id)).map((p) => p.id);
      return add.length ? { selected: [...s.selected, ...add] } : s;
    }),
  removePlants: (ids) => set((s) => ({ plants: s.plants.filter((p) => !ids.includes(p.id)), selected: s.selected.filter((id) => !ids.includes(id)) })),
  restore: (saved) => {
    // New ids must not clash with the restored ones.
    nextId = Math.max(nextId, ...saved.plants.map((p) => p.id + 1), ...Object.keys(saved.kinds).map((k) => Number(k.slice(1)) + 1).filter(Number.isFinite));
    lastSeed = null;
    set({ ...saved, ...mergeKinds(saved.kinds, saved.kindMeta, saved.plants), selected: [] });
  },
  editSeed: (fn) => set((s) => ({ seed: fn(s.seed) })),
  sow: (cx, cz) =>
    set((s) => {
      // standing now, or sown with a delay and still to come up (see "Staggered start" below)
      const living = s.plants.filter((p) => holdsGround(s, p, s.day));
      if (living.length >= MAX_PLANTS) return s;
      let kinds = s.kinds;
      let kindMeta = s.kindMeta;
      // the kind a flower is sown as (the same settings = the same kind)
      const kindOf = (spec: PlantSpec, name: string, id?: string) => {
        if (spec === s.seed && spec === lastSeed && kinds[lastKind]) return lastKind;
        const same = sameKind(kinds, spec);
        let k = same;
        if (!k) {
          k = `k${nextId++}`;
          kinds = { ...kinds, [k]: spec };
          kindMeta = { ...kindMeta, [k]: { name, flowerId: id } };
        }
        if (spec === s.seed) { lastSeed = spec; lastKind = k; }
        return k;
      };
      // Mixed sowing: each seed is one of the seed and the Shift-picked flowers, at random
      const pool = [{ spec: s.seed, name: s.seedName, id: s.seedId }, ...s.mix];
      const b = s.brush;
      // Formal planting: one seed exactly under the pointer, snapped to the grid; mirrored left ↔ right
      const exact = b.density === 1;
      const g = b.grid ?? 0;
      const snap = (v: number) => (g > 0 ? Math.round(v / g) * g : v);
      const centres: [number, number][] = [[exact ? snap(cx) : cx, exact ? snap(cz) : cz]];
      if (b.mirror && Math.abs(centres[0][0]) > 0.05) centres.push([-centres[0][0], centres[0][1]]);
      const added: GardenPlant[] = [];
      // Staggered start (owner, 2026-12-09): each dab starts later as a whole (up to 12 % × spread of the plant's life
      // cycle), and each seed in it adds its own delay (up to another 12 % × spread), so patches come up one after
      // another and ragged inside. Spread defaults to 1 (the owner confirmed this is right); 0 = all at once.
      const dabAt = Math.random();
      // a mirrored pair of single seeds is one decision: the same flower, both come up or neither, the same start
      const twin = { pick: pool[Math.floor(Math.random() * pool.length)], luck: Math.random(), late: Math.random(), rot: Math.random() };
      for (const [ox, oz] of centres) {
        let placed = 0;
        for (let tries = 0; tries < b.density * 6 && placed < b.density; tries++) {
          if (living.length >= MAX_PLANTS) break;
          const pick = exact ? twin.pick : pool[Math.floor(Math.random() * pool.length)];
          const gap = spacingOf(pick.spec);
          const cycle = kindInfo(pick.spec, s.env).cycle * (b.spread ?? 1);
          const a = Math.random() * Math.PI * 2;
          const r = exact ? 0 : b.radius * Math.sqrt(Math.random());
          const x = ox + Math.cos(a) * r;
          const z = oz + Math.sin(a) * r;
          // Seeds may land close (care as the picture, 2026-12-10: crowded plants grow weak, so thinning matters); only
          // the same spot is refused (35 % of the spacing; was 80 %, which kept every plant apart).
          const room = living.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= Math.max(gap, spacingOf(kinds[p.kind] ?? pick.spec)) ** 2 * SOW_CLOSEST ** 2);
          if (Math.abs(x) > GROUND_HALF - 0.2 || Math.abs(z) > GROUND_HALF - 0.2 || !room) { if (exact) break; continue; }
          placed++;
          // Not every seed comes up (the professor: sown straight in the ground, about a quarter do); wet ground helps.
          // A seed that won't is still sown (it lies there until its time in Grow): every way of sowing, one chance.
          const dud = (exact ? twin.luck : Math.random()) >= sproutChance(s.env.water + sampleField(s.field.water, x, z));
          const kind = kindOf(pick.spec, pick.name, pick.id);
          const late = exact ? twin.late : Math.random();
          // mirrored twins face mirrored ways
          const rot = exact ? (ox === centres[0][0] ? twin.rot : 0.5 - twin.rot) * Math.PI * 2 : Math.random() * Math.PI * 2;
          // Sown grown (owner, 2026-12-10: "after planting it grows out right away"): old enough to be in bloom
          // today, and it grows in on screen over a few seconds (born). The stagger (Spread) now spreads them within
          // their flowering, a dab as a whole and each seed (up to 4 % + 4 % of the life cycle), so a bed still
          // opens unevenly but nothing is left as a bud.
          const id = nextId++;
          // size: 0.8 – 1.25 (was 0.9 – 1.1; individual variation, 2026-12-10)
          const p: GardenPlant = { id, kind, x, z, rot, scale: 0.8 + (exact ? twin.luck : Math.random()) * 0.45, sowDay: s.day + (dabAt + late) * cycle * 0.04, staggered: true, ...(dud ? { dud } : {}) };
          added.push(p);
          living.push(p);
        }
      }
      return added.length ? { kinds, kindMeta, plants: prune([...s.plants, ...added], kinds, s) } : { kinds, kindMeta };
    }),
  plantPoints: (rows) => {
    let placed = 0;
    set((s) => {
      const living = s.plants.filter((p) => holdsGround(s, p, s.day));
      let kinds = s.kinds, kindMeta = s.kindMeta;
      const kindOf = (spec: PlantSpec, name: string, id?: string) => {
        let k = sameKind(kinds, spec);
        if (!k) { k = `k${nextId++}`; kinds = { ...kinds, [k]: spec }; kindMeta = { ...kindMeta, [k]: { name, flowerId: id } }; }
        return k;
      };
      const pool = [{ spec: s.seed, name: s.seedName, id: s.seedId }, ...s.mix];
      const spread = s.brush.spread ?? 1;
      const added: GardenPlant[] = [];
      rows.forEach((row, j) => {
        // a mix: rows take turns (Rows); one row (Area): each plant at random
        const rowPick = rows.length > 1 ? pool[j % pool.length] : null;
        for (const [x, z] of row) {
          if (living.length >= MAX_PLANTS) return;
          if (Math.abs(x) > GROUND_HALF - 0.2 || Math.abs(z) > GROUND_HALF - 0.2) continue;
          const pick = rowPick ?? pool[Math.floor(Math.random() * pool.length)];
          const gap = spacingOf(pick.spec);
          if (!living.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= (Math.max(gap, spacingOf(kinds[p.kind] ?? pick.spec)) * SOW_CLOSEST) ** 2)) continue;
          const id = nextId++;
          const cycle = kindInfo(pick.spec, s.env).cycle * spread;
          // the same germination chance as the brush (sproutChance, the water there)
          const dud = Math.random() >= sproutChance(s.env.water + sampleField(s.field.water, x, z));
          const p: GardenPlant = { id, kind: kindOf(pick.spec, pick.name, pick.id), x, z, rot: Math.random() * Math.PI * 2, scale: 0.85 + Math.random() * 0.3,
            sowDay: s.day + Math.random() * cycle * 0.05, staggered: true, ...(dud ? { dud } : {}) };
          added.push(p);
          living.push(p);
        }
      });
      placed = added.length;
      return added.length ? { kinds, kindMeta, plants: prune([...s.plants, ...added], kinds, s) } : s;
    });
    return placed;
  },
  erase: (cx, cz) =>
    set((s) => {
      // Only what is standing now or still to come up from this sowing; plants of other times are left alone.
      const r2 = s.brush.radius ** 2;
      const under = (p: GardenPlant) => (p.x - cx) ** 2 + (p.z - cz) ** 2 <= r2;
      let plants = s.plants.filter((p) => (!isAlive(s, p, s.day) && p.sowDay <= s.day) || !under(p));
      // Remains on the ground are cleaned away (kept in the history, so the timeline before today still shows them).
      let cleaned = false;
      // and so are dead plants left standing dry (2026-12-11: they stay until the player cleans them)
      const remains = (p: GardenPlant) => under(p) && (isLitter(s, p, s.day) || isDryRemains(s, p, s.day));
      if (plants.some(remains)) {
        cleaned = true;
        // on the quarter day, as Litter.tsx draws by quarter days (else it would show until the next quarter)
        const at = Math.floor(s.day * 4) / 4;
        plants = plants.map((p) => (remains(p) ? { ...p, cleared: at } : p));
      }
      // vines too: one whose stroke passes under the brush (seen from above) goes
      const near = (v: GardenVine) => {
        const st = worldStroke(v, s.props);
        for (let i = 0; i < st.length; i += 6) if ((st[i] - cx) ** 2 + (st[i + 2] - cz) ** 2 <= r2) return true;
        return false;
      };
      const vines = s.vines.some(near) ? s.vines.filter((v) => !near(v)) : s.vines;
      if (!cleaned && plants.length === s.plants.length && vines === s.vines) return s;
      return { plants, vines, selVine: vines.some((v) => v.id === s.selVine) ? s.selVine : null };
    }),
  thin: (cx, cz) =>
    set((s) => {
      // The most crowded plant standing under the brush, if it is crowded at all; ties: the smaller one. Pulling
      // stops by itself once the patch has room, so dragging over a thinned bed does nothing more.
      const crowd = crowdMap(s);
      const r2 = s.brush.radius ** 2;
      let worst: GardenPlant | null = null, most = THIN_FROM;
      for (const p of s.plants) {
        if (!isAlive(s, p, s.day) || (p.x - cx) ** 2 + (p.z - cz) ** 2 > r2) continue;
        const c = (crowd.get(p.id) ?? 0) + (1.1 - p.scale) * 0.1;
        if (c > most) { most = c; worst = p; }
      }
      if (!worst) return s;
      const id = worst.id;
      // Pulled, not deleted: it lies where it stood until cleaned (and is back if the timeline goes before today).
      return { plants: s.plants.map((p) => (p.id === id ? { ...p, pulled: s.day } : p)), selected: s.selected.filter((x) => x !== id) };
    }),
  cutBack: (cx, cz) =>
    set((s) => {
      const r2 = s.brush.radius ** 2;
      let changed = false;
      const plants = s.plants.map((p) => {
        if ((p.x - cx) ** 2 + (p.z - cz) ** 2 > r2 || !isAlive(s, p, s.day) || p.cut !== undefined) return p;
        if ((p.pruned ?? 0) >= MAX_PRUNES) return p;
        const t = kindInfo(s.kinds[p.kind], s.env).timing;
        const age = s.day - p.sowDay, back = t.germinate + t.vegetative * PRUNE_TO;
        if (age < t.germinate + t.vegetative - t.bud) return p; // nothing to cut yet: no buds or flowers
        changed = true;
        // cut back to a leafy plant just before budding: its clock goes back, so it regrows, buds and flowers
        // again, and lives on that much longer (sowDay moves; the timeline before today shows it the new way)
        return { ...p, sowDay: s.day - back, pruned: (p.pruned ?? 0) + 1, sowed: undefined };
      });
      return changed ? { plants } : s;
    }),
  clear: () => set({ plants: [], kinds: {}, kindMeta: {}, day: 0, selected: [], plots: [] }),
  addPlot: (how, outline, planted) => set((s) => ({
    plots: [...s.plots, { id: Date.now() % 1e9, how, outline, planted, name: s.seedName || "Plants", day: s.day }],
    showPlots: true,
  })),
  removePlot: (id) => set((s) => ({ plots: s.plots.filter((p) => p.id !== id) })),
  setEnv: (patch) => set((s) => ({ env: { ...ENV_DEFAULT, ...s.env, ...patch } })),
  setBrush: (patch) => set((s) => ({ brush: { ...s.brush, ...patch } })),
  setPlaying: (on) => set({ playing: on }),
  setSpeed: (v) => set({ speed: v }),
  setAfterJump: (v) => set({ afterJump: v }),
  // Jump to a day (the Time slider). Going back clears declines that hadn't begun by then, so the garden replays
  // with today's environment. Jumping pauses; Play continues from there.
  setDay: (day) =>
    set((s) => {
      day = Math.max(0, day);
      const plants = s.plants.map((p) => {
        if (p.cut !== undefined && p.cut > day - p.sowDay) return { ...p, cut: undefined };
        return p;
      });
      return { day, playing: false, plants: settle(plants, s, s.day, day) };
    }),
  // The one garden clock (owner, 2026-12-11): playing time goes in whole quarter days, so Speed changes only how
  // fast they are played, never what is worked out (the same steps at any speed).
  // The one garden clock (owner, 2026-12-11): the day runs on smoothly every frame; the ecosystem steps on each whole
  // quarter day passed (stepGarden), so Speed changes only how fast they come, never what is worked out.
  tick: (dt) => {
    const s = get();
    if (!s.playing) return;
    get().advance(Math.min(dt, 0.1) * s.speed);
  },
  advance: (days) => {
    // in quarter-day steps, like ticks, so a long jump plays the same garden as playing it frame by frame
    for (let left = days; left > 1e-9; ) {
      const d = Math.min(0.25, left);
      left -= d;
      stepGarden(d);
    }
  },
}));

/** Care (care.ts): the standing plants under a dab of the Sun / Water / Wind brush take some in, and answer at once
 *  (pulse). The plants array changes only if one was reached. */
function careUnder(s: GardenState, x: number, z: number, which: "sun" | "water" | "wind", k: number, dir?: { x: number; z: number }): GardenPlant[] {
  const r = s.brush.radius;
  let hit = false;
  const out = s.plants.map((p) => {
    const d2 = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d2 > r * r || p.sowDay > s.day || p.pulled !== undefined || !isAlive(s, p, s.day)) return p;
    const f = 1 - d2 / (r * r); // full at the centre, none at the rim
    hit = true;
    pulse(p.id, which, f * Math.min(1.5, Math.abs(k)), dir);
    return { ...p, care: addCare(p.care, which, f * k, dir) };
  });
  return hit ? out : s.plants;
}

/** One step of garden time (tick / advance): the day moves on (plants settle), and on every whole quarter day passed
 *  the ecosystem takes one exact quarter-day step there: water runs, seeds sow, the soil and the plants' stress move
 *  on. A new day begins with its weather (dayHook). The same quarter steps at any speed or frame rate. */
function stepGarden(days: number) {
  const get = useGarden.getState, set = useGarden.setState;
  const from = get().day, to = from + days;
  for (let q = Math.floor(from * 4 + 1e-9) + 1; q <= Math.floor(to * 4 + 1e-9); q++) {
    const at = q / 4;
    if (q % 4 === 0 && dayHook) dayHook(at);
    const s = get();
    let plants = settle(s.plants, s, s.day, at);
    // the ecosystem reads the day's weather, the looks the player's own conditions
    const eco = s.weatherEnv ? { ...s, env: s.weatherEnv } : s;
    let field = s.field;
    // Set up, then let it grow (owner, 2026-12-10): painted water is a lasting condition of the ground, like
    // the soil, not care to repeat. It doesn't dry, isn't drunk away and doesn't seep; it only runs along channels.
    if (spreadWater(s.field.water, s.field.chan, 0.25, false)) field = { ...s.field, v: s.field.v + 1 };
    plants = selfSow(plants, eco, at);
    if (soilStep(plants, eco, at, 0.25)) field = { ...(field === s.field ? s.field : field), v: s.field.v + 1 };
    const st = stressStep({ ...eco, plants, field }, at, 0.25);
    set({ day: at, plants: st.plants, stress: st.stress, damage: st.damage, steady: st.steady, grewIn: st.grewIn, ...(field === s.field ? {} : { field }) });
  }
  const s = get();
  if (s.day < to) {
    const plants = settle(s.plants, s, s.day, to);
    set({ day: to, ...(plants === s.plants ? {} : { plants }) });
  }
}

/** Called as each new garden day begins (play/Rounds.tsx: the day's weather). */
let dayHook: ((day: number) => void) | null = null;
export const setDayHook = (f: ((day: number) => void) | null) => { dayHook = f; };

/** Day when a plant's decline is over (it stops being drawn); before cut is known, from its life in this garden. */
/**
 * Right end of a garden timeline: the last plant's end of life, at least `min` days, and at least today. It must
 * never grow with the day itself: that was a feedback loop (end = day × 1.5, drag to the end, end grows again…)
 * that ran the garden day up to 8 × 10¹⁴ (fixed 2026-12-09).
 */
export function timelineEnd(s: Pick<GardenState, "kinds" | "env" | "plants" | "day">, min: number): number {
  let end = Math.max(min, s.day);
  for (const p of s.plants) if (s.kinds[p.kind]) end = Math.max(end, endOf(s, p));
  return Math.ceil(end / 10) * 10;
}

/** This plant's own timing: its kind's in this garden, varied by its genes (flowering pace, life; 2026-12-10). */
export function timingOf(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): GrowthTiming {
  return variedTiming(kindInfo(s.kinds[p.kind], s.env).timing, genesOf(p.id));
}
/** Age at which a plant's first flower opens: until then thirst slows it (stressStep). */
export interface Plot { id: number; how: "area" | "rows"; outline: [number, number][]; planted: number; name: string; day: number }
/** Conditions it grew under, plus the form it has grown (2026-12-11, owner: grown branches, stem curvature and leaves
 *  formed are irreversible): the most height / count (vigor) / leaf size / thickness it has reached, which a later
 *  poor spell doesn't take back; only new growth slows. */
export interface GrewIn { sun: number; water: number; wx: number; wz: number; h?: number; v?: number; l?: number; t?: number }
/** The form it would grow to under conditions `c`, its crowding, the soil at its foot and the care it was given
 *  (2026-12-11: those are irreversible too). Sizes only, so rot doesn't matter. */
function formUnder(s: GardenState, p: GardenPlant, c: GrewIn): { h: number; v: number; l: number; t: number } {
  let lk = lookOf({ ...s.env, sun: c.sun, water: c.water, wind: Math.hypot(c.wx, c.wz), windDir: (Math.atan2(c.wz, c.wx) * 180) / Math.PI }, 0, undefined, responseOf(s.kinds[p.kind]));
  lk = crowdLook(lk, Math.round((crowdMap(s).get(p.id) ?? 0) * 10) / 10);
  lk = nutrientLook(lk, 50 + Math.round(sampleField(s.field.nutr, p.x, p.z) / 5) * 5);
  lk = careLook(lk, careStep(p.care), p.rot);
  return { h: lk.height, v: lk.vigor, l: lk.leaf, t: lk.thick };
}
/** Days of wind over its tolerance it takes, on average, to snap one branch of a stiff plant (flexible ones bend). */
const SNAP_DAYS = 12;
/** Leaves blown off (owner, 2026-12-11): at most this share; a full day of the worst wind takes STRIP_DAY of them,
 *  and they grow back by REGROW_DAY a day while it grows (a quarter of that once grown). */
const STRIP_MOST = 0.7, STRIP_DAY = 0.25, REGROW_DAY = 0.015;
/** Share of its growing time over which the memory catches up with new conditions (time constant). */
const MEMORY_SPAN = 0.3;
/** Sun, water and wind where a plant stands now, as stressOf reads them. */
function conditionsAt(s: GardenState, p: GardenPlant): GrewIn {
  const kind = s.kinds[p.kind];
  const sun = s.env.sun + sampleField(s.field.sun, p.x, p.z) - (shadeMap(s).get(p.id) ?? 0) * SHADE_SUN;
  const water = s.env.water + sampleRoots(s.field.water, p.x, p.z, rootsOf(kind)) - (waterTakenMap(s).get(p.id) ?? 0);
  const w = windAt(s.env, s.field, p.x, p.z), a = (w.windDir * Math.PI) / 180;
  return { sun, water, wx: w.wind * Math.cos(a), wz: w.wind * Math.sin(a) };
}
export function growUntil(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): number {
  const t = timingOf(s, p);
  return t.germinate + t.vegetative + t.bud;
}
export function endOf(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): number {
  const t = timingOf(s, p);
  if (p.dud) return p.sowDay + t.germinate; // never came up: gone at its germination time
  const end = p.sowDay + (p.cut ?? t.life) + t.decline;
  return p.pulled !== undefined ? Math.min(end, p.pulled) : end;
}
/** Its remains lie on the ground on `day` (care as the picture, layer 2): a plant pulled with Thin, from then until
 *  Clean takes it (2026-12-11, owner: remains stay until the player cleans them; they no longer rot away). */
export function isLitter(s: Pick<GardenState, "kinds" | "env"> & { plants?: GardenPlant[] }, p: GardenPlant, day: number): boolean {
  if (!s.kinds[p.kind] || p.dud || !(day >= endOf(s, p) && (p.cleared === undefined || day < p.cleared))) return false;
  // pulled with Thin; or dead and fallen over (older than the DRY_STANDING newest dead)
  return p.pulled !== undefined || (!!s.plants && !standingDead(s as Pick<GardenState, "kinds" | "env" | "plants">, day).has(p.id));
}
/** At most this many dead plants stand dry (owner, 2026-12-11: a cap, so a neglected garden stays light); older ones
 *  fall over and lie as litter, which costs little to draw. Both stay until Clean. */
export const DRY_STANDING = 40;
let standingCache: { plants: GardenPlant[]; day: number; set: Set<number> } | null = null;
/** The dead plants standing on `day`: the DRY_STANDING that died last (not pulled, not cleaned). */
function standingDead(s: Pick<GardenState, "kinds" | "env" | "plants">, day: number): Set<number> {
  const q = Math.floor(day * 4) / 4;
  if (standingCache && standingCache.plants === s.plants && standingCache.day === q) return standingCache.set;
  const dead = s.plants
    .filter((p) => s.kinds[p.kind] && !p.dud && p.pulled === undefined && q >= endOf(s, p) && (p.cleared === undefined || q < p.cleared))
    .map((p) => [p.id, endOf(s, p)] as const)
    .sort((a, b) => b[1] - a[1]);
  const set = new Set(dead.slice(0, DRY_STANDING).map((d) => d[0]));
  standingCache = { plants: s.plants, day: q, set };
  return set;
}
/** A plant that died (of age or harm) and is left standing dry on `day` (owner, 2026-12-11: "the withered ones are
 *  not cleaned away, they stay"): from the end of its decline until Clean takes it. The view keeps showing it at its
 *  driest (GardenView), instead of dissolving away. */
export function isDryRemains(s: Pick<GardenState, "kinds" | "env" | "plants">, p: GardenPlant, day: number): boolean {
  if (!s.kinds[p.kind] || p.pulled !== undefined || p.dud) return false;
  return day >= endOf(s, p) && (p.cleared === undefined || day < p.cleared) && standingDead(s, day).has(p.id);
}
/** Days litter takes to rot away into the soil (Ecosystem design §5 / §8 Decomposition, 2026-12-10). */
export const ROT_DAYS = 60;
/** Time-lapse span (owner, 2026-12-09): from the first sowing to the last plant gone, of the plants still to come,
 *  growing or not yet sown on `day` (all plants when none are). Null with no plants. */
export function lifeSpan(s: Pick<GardenState, "kinds" | "env" | "plants" | "day">): { from: number; to: number } | null {
  const known = s.plants.filter((p) => s.kinds[p.kind]);
  const live = known.filter((p) => endOf(s, p) > s.day);
  const list = live.length ? live : known;
  if (!list.length) return null;
  return { from: Math.min(...list.map((p) => p.sowDay)), to: Math.max(...list.map((p) => endOf(s, p))) };
}
/**
 * Time-lapse pacing (owner, 2026-12-09: "the living time should take 90 %"): the span is cut into buckets, each one
 * "living" (some plant is sown and not yet in its decline) or not (only declining plants, or none). Living buckets
 * share `living` of the playing time, the rest share what's left, so the dying goes by quickly. Returns the garden
 * speed (days per second) for each bucket; uniform when the span is all one or the other.
 */
export function lapsePace(s: Pick<GardenState, "kinds" | "env" | "plants">, span: { from: number; to: number }, seconds: number, living = 0.9, buckets = 300): number[] {
  const known = s.plants.filter((p) => s.kinds[p.kind]);
  const lives = known.map((p) => [p.sowDay, p.sowDay + (p.cut ?? timingOf(s, p).life)]);
  const size = (span.to - span.from) / buckets;
  const alive = Array.from({ length: buckets }, (_, i) => {
    const d = span.from + (i + 0.5) * size;
    return lives.some(([a, b]) => d >= a && d < b);
  });
  const nL = alive.filter(Boolean).length, nD = buckets - nL;
  const share = nL && nD ? living : nL ? 1 : 0;
  return alive.map((on) => size / ((on ? share / nL : (1 - share) / nD) * seconds));
}
/** In flower on `day`: alive, grown, and not yet past its life. */
export function isBlooming(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant, day: number): boolean {
  if (!isAlive(s, p, day)) return false;
  const age = day - p.sowDay;
  return age >= growUntil(s, p) && age < (p.cut ?? timingOf(s, p).life);
}
/** Day it comes up out of the ground. */
export function sproutDay(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): number {
  return s.kinds[p.kind] ? p.sowDay + timingOf(s, p).germinate : Infinity;
}
/** Sown by `day` and not gone yet. */
export function isAlive(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant, day: number): boolean {
  return day >= p.sowDay && day < endOf(s, p) && !!s.kinds[p.kind];
}

/**
 * A plant starts declining when it reaches its life in this garden — or right away, if the garden just got worse
 * and it is already past its new life (so it withers instead of vanishing): cut = the later of its life and its age
 * on the previous day. Dead plants are kept (hidden) so the Time slider can go back to them.
 */
function settle(plants: GardenPlant[], s: Pick<GardenState, "kinds" | "env">, prevDay: number, day: number): GardenPlant[] {
  let out: GardenPlant[] | null = null;
  plants.forEach((p, i) => {
    if (p.cut !== undefined || day < p.sowDay) return;
    const life = timingOf(s, p).life;
    const age = day - p.sowDay;
    if (age < life) return;
    out ??= [...plants];
    out[i] = { ...p, cut: Math.max(life, Math.min(age, prevDay - p.sowDay)) };
  });
  return out ?? plants;
}

/** Keep the history from growing forever: drop the plants that died longest ago beyond KEEP. */
const KEEP = 3000;
function prune(plants: GardenPlant[], kinds: Record<string, PlantSpec>, s: Pick<GardenState, "env">): GardenPlant[] {
  if (plants.length <= KEEP) return plants;
  const st = { kinds, env: s.env };
  return [...plants].sort((a, b) => endOf(st, b) - endOf(st, a)).slice(0, KEEP);
}

/** Prune: how far back a cut takes a plant (share of its growing time before flowering), and how often it can be cut. */
const PRUNE_TO = 0.78; // leafy and nearly full height, just before its buds come
export const MAX_PRUNES = 3;

/** The bed is a square, GROUND_HALF from the centre to each side (owner, 2026-12-09: 8 × 8 m; was a 5 m circle). */
export const GROUND_HALF = 4;
/** Centre to corner: how far the lights, shadows and motes have to reach. */
export const GROUND_RADIUS = GROUND_HALF * Math.SQRT2;

/** A vine's stroke in garden space (from its host shape's frame when it has one). */
export function worldStroke(v: GardenVine, props: GardenProp[]): number[] {
  const host = v.host !== undefined ? props.find((p) => p.id === v.host) : undefined;
  return host ? strokeFrame(v.stroke, host, "world") : v.stroke;
}

// ── Care as the picture, layer 2 (2026-12-10): chance sprouting, crowding, thinning ──────────────────────────────
/** Holds its spot against new seeds on `day` (owner, 2026-12-11): a seed not yet up or a standing plant. A plant
 *  withering (from age or harm) or dead no longer does, so a gap left by losses can be sown again at once. */
export function holdsGround(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant, day: number): boolean {
  if (p.sowDay > day) return true;
  return isAlive(s, p, day) && (p.cut === undefined || day < p.sowDay + p.cut);
}
/** Seeds closer than this × their spacing are refused (the same spot). */
const SOW_CLOSEST = 0.35;
/** Chance a seed comes up, from the water where it lands (global + painted): 40 % at 50, 10 % dry, 85 % soaked. */
export function sproutChance(water: number): number {
  return Math.max(0.1, Math.min(0.85, 0.4 + ((water - 50) / 50) * 0.45));
}
const CROWD_REACH = 1.5;
/** How much a neighbour of another kind counts toward crowding (1 = as much as one of its own kind). */
const MIXED_CROWD = 0.45;
/** Thin pulls only plants at least this crowded. */
const THIN_FROM = 0.15;

/**
 * How crowded each standing plant is (0 = room all round, 1+ = hemmed in): for each neighbour standing the same day
 * and nearer than CROWD_REACH × the larger of their two spacings, 1 − distance / reach is added. (Roots and leaves
 * reach further than the sowing gap, so even a bed sown at the old 80 % gap is a little crowded.) Cached per plants list, kinds
 * and whole day, so every plant reading it costs one lookup. Rounded to 0.05 so tiny changes don't redraw plants.
 */
let crowdCache: { plants: GardenPlant[]; kinds: Record<string, PlantSpec>; day: number; map: Map<number, number> } | null = null;
export function crowdMap(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): Map<number, number> {
  const day = Math.floor(s.day);
  if (crowdCache && crowdCache.plants === s.plants && crowdCache.kinds === s.kinds && crowdCache.day === day) return crowdCache.map;
  const up = s.plants.filter((p) => s.kinds[p.kind] && isAlive(s, p, day));
  const gap = up.map((p) => spacingOf(s.kinds[p.kind]));
  const sum = new Float32Array(up.length);
  for (let i = 0; i < up.length; i++)
    for (let j = i + 1; j < up.length; j++) {
      const r = Math.max(gap[i], gap[j]) * CROWD_REACH;
      const d = Math.hypot(up[i].x - up[j].x, up[i].z - up[j].z);
      if (d >= r) continue;
      // different kinds share ground more easily (other heights, roots, flowering times: Cottage planting,
      // 2026-12-10); the same kind side by side competes fully
      const w = (1 - d / r) * (up[i].kind === up[j].kind ? 1 : MIXED_CROWD);
      sum[i] += w; sum[j] += w;
    }
  const map = new Map<number, number>();
  up.forEach((p, i) => map.set(p.id, Math.round(Math.min(2, sum[i]) * 20) / 20));
  crowdCache = { plants: s.plants, kinds: s.kinds, day, map };
  return map;
}

// ── Sharing water 争水 (Resource Competition, 2026-12-10) ─────────────────────────────────────────────────────────
// Painted water lasts (set up, then let it grow), so plants don't drink it away; instead neighbours whose roots
// overlap share it. Each grown neighbour takes up to WATER_TAKE of a plant's water (0 – 100 scale), by how much their
// roots overlap (plant/roots.ts) and how grown it is; at most WATER_TAKE_MAX in all. Thinning gives it back.
export const WATER_TAKE = 6;
const WATER_TAKE_MAX = 30;
/** Roots compete where they really cross: within this share of the two roots' reach together. */
const ROOT_SHARE = 0.6;
let waterCache: { plants: GardenPlant[]; kinds: Record<string, PlantSpec>; day: number; map: Map<number, number> } | null = null;
/** Water each standing plant loses to its neighbours (whole numbers; cached per plants list, kinds and whole day). */
export function waterTakenMap(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): Map<number, number> {
  const day = Math.floor(s.day);
  if (waterCache && waterCache.plants === s.plants && waterCache.kinds === s.kinds && waterCache.day === day) return waterCache.map;
  const up = s.plants.filter((p) => s.kinds[p.kind] && isAlive(s, p, day));
  const roots = up.map((p) => rootsOf(s.kinds[p.kind]) * Math.max(0.3, p.scale));
  const grown = up.map((p) => {
    const t = timingOf(s, p);
    return Math.max(0, Math.min(1, (day - p.sowDay) / Math.max(1, t.germinate + t.vegetative)));
  });
  const take = new Float32Array(up.length);
  for (let i = 0; i < up.length; i++)
    for (let j = i + 1; j < up.length; j++) {
      const reach = (roots[i] + roots[j]) * ROOT_SHARE;
      const d = Math.hypot(up[i].x - up[j].x, up[i].z - up[j].z);
      if (d >= reach) continue;
      const o = 1 - d / reach;
      take[i] += WATER_TAKE * o * grown[j];
      take[j] += WATER_TAKE * o * grown[i];
    }
  const map = new Map<number, number>();
  up.forEach((p, i) => map.set(p.id, Math.round(Math.min(WATER_TAKE_MAX, take[i]))));
  waterCache = { plants: s.plants, kinds: s.kinds, day, map };
  return map;
}

// ── Self-sowing 自播 (care as the picture, layer 2, 2026-12-10) ──────────────────────────────────────────────────
// A plant that flowered and set seed drops 3–6 seeds around it when it dies; each comes up by the same chance as a
// sown seed (sproutChance, the water there), 5–30 days later. Left alone, a patch fills in and goes wild; Clean over
// it before they come up sweeps the seed away (erase takes plants still to come). Only played time sows (not timeline
// jumps), only plants that died in the last SOW_WINDOW days (so older gardens don't all sow at once), and only while
// the garden has room (MAX_PLANTS, the same spacing as sowing).
const SOW_WINDOW = 30;

function selfSow(plants: GardenPlant[], s: Pick<GardenState, "kinds" | "env" | "field">, day: number): GardenPlant[] {
  const ready = plants.filter((p) => {
    if (p.sowed || !s.kinds[p.kind]) return false;
    const end = endOf(s, p);
    if (end > day || end < day - SOW_WINDOW) return false;
    const t = kindInfo(s.kinds[p.kind], s.env).timing;
    return end - p.sowDay >= t.germinate + t.vegetative + t.flowering * 0.5; // it flowered and set seed
  });
  if (!ready.length) return plants;
  const living = plants.filter((p) => holdsGround(s, p, day));
  const added: GardenPlant[] = [];
  for (const parent of ready) {
    const spec = s.kinds[parent.kind];
    const gap = spacingOf(spec), end = endOf(s, parent);
    // how it spreads comes from its form (plant/roots.ts): wind-blown seed, dropped seed, offsets, spores
    const how = spreadOf(spec);
    const drops = how.count[0] + Math.floor(Math.random() * (how.count[1] - how.count[0] + 1));
    const wind = windAt(s.env, s.field, parent.x, parent.z);
    const wa = (wind.windDir * Math.PI) / 180, blow = Math.min(1, wind.wind / 60);
    for (let i = 0; i < drops && living.length < MAX_PLANTS; i++) {
      const r = gap * (how.reach[0] + Math.random() * (how.reach[1] - how.reach[0]));
      // carried downwind: the stronger the wind, the more of them land on its lee side, and further
      let a = how.downwind && Math.random() < 0.4 + 0.5 * blow ? wa + (Math.random() - 0.5) * 1.2 : Math.random() * Math.PI * 2;
      let far = how.downwind ? 1 + 0.6 * blow : 1;
      // Wind care (care.ts): a plant combed by the wind throws its seed further, that way
      const carried = careSeed(parent.care);
      if (carried && Math.random() < 0.5 + 0.4 * carried.far) { far *= 1 + carried.far; a = carried.dir + (Math.random() - 0.5) * 0.9; }
      const x = parent.x + Math.cos(a) * r * far, z = parent.z + Math.sin(a) * r * far;
      if (Math.abs(x) > GROUND_HALF - 0.2 || Math.abs(z) > GROUND_HALF - 0.2) continue;
      // offsets grow in a clump, closer than seed would
      const closest = how.mode === "offsets" ? SOW_CLOSEST * 0.6 : SOW_CLOSEST;
      if (!living.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= (Math.max(gap, spacingOf(s.kinds[p.kind] ?? spec)) * closest) ** 2)) continue;
      const wet = s.env.water + sampleField(s.field.water, x, z);
      if (how.wet && wet < 55) continue; // spores need wet ground
      if (Math.random() >= Math.min(1, sproutChance(wet) * how.sprout)) continue;
      const p: GardenPlant = { id: nextId++, kind: parent.kind, x, z, rot: Math.random() * Math.PI * 2, scale: 0.85 + Math.random() * 0.25,
        sowDay: end + 5 + Math.random() * 25, staggered: true, wild: true };
      added.push(p);
      living.push(p);
    }
  }
  const ids = new Set(ready.map((p) => p.id));
  return [...plants.map((p) => (ids.has(p.id) ? { ...p, sowed: true } : p)), ...added];
}

// ── Nutrients 养分 (Ecosystem design §3 / §5, 2026-12-10) ──────────────────────────────────────────────────────────
// Every standing plant draws nutrients from the soil around its foot (more when grown); litter rotting away gives
// back what its plant had, spread a little round where it lay. A bed that is swept clean every time slowly gets
// poorer; one left to rot stays rich (and messy). Played time only, like the water.
/** Nutrients a full-grown plant takes per day (in field units at its foot). */
const USE_PER_DAY = 0.35;
/** Nutrients a full-grown plant's litter gives back over its whole rot. */
const RETURN_TOTAL = 26;

/** One step of `days` on the nutrient grid; true if it changed. Changes the grid in place. */
export function soilStep(plants: GardenPlant[], s: Pick<GardenState, "kinds" | "env" | "field">, day: number, days: number): boolean {
  if (!(days > 0)) return false;
  let changed = false;
  for (const p of plants) {
    const kind = s.kinds[p.kind];
    if (!kind || day < p.sowDay) continue;
    const t = kindInfo(kind, s.env).timing;
    const reach = rootsOf(kind); // root range (plant/roots.ts): it drinks and feeds this far round its foot
    if (isAlive(s, p, day)) {
      const grown = Math.min(1, (day - p.sowDay) / (t.germinate + t.vegetative));
      if (grown <= 0) continue;
      paintField(s.field.nutr, p.x, p.z, reach, -USE_PER_DAY * grown * days);
      changed = true;
    } else if (s.kinds[p.kind] && !p.dud && day >= endOf(s, p) && day < endOf(s, p) + ROT_DAYS && (p.cleared === undefined || day < p.cleared)) {
      // remains give their goodness back to the soil over ROT_DAYS (they stay to be seen until cleaned)
      const end = endOf(s, p);
      const size = Math.min(1, Math.max(0.08, (end - p.sowDay) / (t.germinate + t.vegetative)));
      paintField(s.field.nutr, p.x, p.z, reach, (RETURN_TOTAL * size * days) / ROT_DAYS);
      changed = true;
    }
  }
  return changed;
}

// ── Shading 遮荫 (Ecosystem design §3 / §5, 2026-12-10) ─────────────────────────────────────────────────────────────
// Every standing plant casts a soft shadow on the ground away from the sun (env.sunDir; the sun ~45° up, so about as
// long as the plant is tall). A shorter plant standing in a taller one's shadow gets less sun (GardenView takes
// SHADE_SUN × shade off its sun), so it grows sparse and flowers less; thin or lose the tall one and it comes back.
/** Sun (0 – 100 scale) a plant in full shade loses. */
export const SHADE_SUN = 55;

/** How tall a plant stands on `day` (m, its stem's design length × size × how grown; 0 if not up). */
export function heightOf(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant, day: number): number {
  const kind = s.kinds[p.kind];
  if (!kind || !isAlive(s, p, day)) return 0;
  const t = kindInfo(kind, s.env).timing;
  const grown = Math.max(0, Math.min(1, (day - p.sowDay - t.germinate * 0.5) / (t.germinate * 0.5 + t.vegetative)));
  return kind.parts.stem.shape.length * p.scale * grown;
}

/** A plant's shadow on the ground: a soft disc this far from its foot, away from the sun. */
export function shadowOf(sunDir: number, x: number, z: number, h: number) {
  const a = (sunDir * Math.PI) / 180;
  return { x: x - Math.cos(a) * h * 0.6, z: z - Math.sin(a) * h * 0.6, r: Math.max(0.15, h * 0.55) };
}

let shadeCache: { plants: GardenPlant[]; kinds: Record<string, PlantSpec>; day: number; sunDir: number; map: Map<number, number> } | null = null;
/** Shade on each standing plant from taller neighbours, 0 – 1 (in steps of 0.05; whole days; cached like crowdMap). */
export function shadeMap(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): Map<number, number> {
  const day = Math.floor(s.day);
  const sunDir = s.env.sunDir;
  if (shadeCache && shadeCache.plants === s.plants && shadeCache.kinds === s.kinds && shadeCache.day === day && shadeCache.sunDir === sunDir) return shadeCache.map;
  const up = s.plants.map((p) => ({ p, h: heightOf(s, p, day) })).filter((u) => u.h > 0);
  const map = new Map<number, number>();
  for (const a of up) {
    let shade = 0;
    for (const b of up) {
      if (b === a || b.h <= a.h * 1.1) continue;
      const sh = shadowOf(sunDir, b.p.x, b.p.z, b.h);
      const d = Math.hypot(a.p.x - sh.x, a.p.z - sh.z);
      if (d >= sh.r * 1.4) continue;
      // deeper in the middle of the shadow, and the more the neighbour towers over it
      shade += (1 - d / (sh.r * 1.4)) * Math.min(1, (b.h - a.h) / b.h * 1.6);
    }
    map.set(a.p.id, Math.round(Math.min(1, shade) * 20) / 20);
  }
  shadeCache = { plants: s.plants, kinds: s.kinds, day, sunDir, map };
  return map;
}

// ── Survival 存活 (Ecosystem design §4, owner 2026-12-10) ──────────────────────────────────────────────────────────
// Each standing plant reads where it stands every quarter day of played time: too dark (after shading), too dry, too
// wet, poor soil, crowded, too windy, each against what it can bear (needsInfo). Bad conditions add stress — about
// DIE_DAYS of one full problem and it dies; several add up — and good ones take it away in about half that. It wilts
// from WILT_FROM, flowers less from 0.6, and at 1 its decline begins (cut), then litter and rot as for any plant.
export const DIE_DAYS = 14;
// Survival & Damage (owner's P0.3, 2026-12-11): Healthy → Stressed → Damaged → Dead, and Recovering for a plant
// not yet dead whose conditions came good. Stress (0 – 1) follows the conditions; past DAMAGE_FROM it does damage
// (0 – 1), about DAMAGE_DAYS of the worst stress to full damage. Death is a chance each day that grows with damage
// (DIE_RISK × damage², much less once the stress is gone), and certain at full damage; so it comes from how bad it
// is, for how long, how much the kind bears (its needs, in stressOf) and its own hardiness (per plant, 0.8 – 1.2,
// more when watered regularly), and chance. Damage mends in about HEAL_DAYS of good conditions.
export const DAMAGE_FROM = 0.6;
const DAMAGE_DAYS = 10, HEAL_DAYS = 25, DIE_RISK = 0.3;
/** A plant's own hardiness 0.8 – 1.2 (from its id, so it stays the same). */
/** The cause that last did a plant damage (so a death after the stress eased still names it). */
const hurtBy = new Map<number, StressCause>();
export const hardinessOf = (p: GardenPlant) => 0.8 + 0.4 * (((Math.sin(p.id * 12.9898) * 43758.5453) % 1 + 1) % 1);
export type Health = "Healthy" | "Stressed" | "Damaged" | "Recovering" | "Dead";
/** Its state on `day` (P0.3). Dead: killed by bad conditions (it lies withering, then as litter). */
export function healthOf(s: Pick<GardenState, "kinds" | "env" | "stress" | "damage" | "plants" | "field" | "day">, p: GardenPlant, day: number): Health {
  if (p.died !== undefined && day >= p.sowDay + (p.cut ?? Infinity)) return "Dead";
  const st = s.stress[p.id] ?? 0, dmg = s.damage[p.id] ?? 0;
  // conditions fixed: it is on the mend even while the wilt (stress) still eases
  if (dmg >= 0.05 && st >= WILT_FROM && stressOf(s, p).total <= 0.05) return "Recovering";
  if (st >= WILT_FROM) return dmg >= 0.25 ? "Damaged" : "Stressed";
  return dmg >= 0.05 ? "Recovering" : "Healthy";
}
const MEND_DAYS = 7;
export const WILT_FROM = 0.3;
/** Days of water in its range for a plant to grow fully steady; a dry or waterlogged spell takes it in STEADY_LOSE. */
export const STEADY_DAYS = 10;
const STEADY_LOSE = 7;
/** A fully steady plant gains stress at this share of the pace (it weathers a bad spell longer). */
export const STEADY_HARDY = 0.5;
/** A fully steady plant blooms this much nearer its best (genes.bloom + this, at most 1). */
export const STEADY_BLOOM = 0.35;
/** A plant as dry as it gets grows at this share of its pace until it flowers (stressStep). */
export const THIRST_SLOW = 0.3;
export type StressCause = "Too dark" | "Thirsty" | "Too wet" | "Hungry" | "Crowded" | "Windswept" | "Scorched";

/** How bad each condition is where the plant stands (0 fine … 1 as bad as it gets), the worst first. */
export function stressOf(s: Pick<GardenState, "plants" | "kinds" | "env" | "field" | "day"> & { heat?: number }, p: GardenPlant): { total: number; causes: [StressCause, number][] } {
  const kind = s.kinds[p.kind];
  if (!kind) return { total: 0, causes: [] };
  const needs = needsInfo(kind).needs;
  const sun = s.env.sun + sampleField(s.field.sun, p.x, p.z) - (shadeMap(s).get(p.id) ?? 0) * SHADE_SUN;
  const roots = rootsOf(kind); // what its roots reach (plant/roots.ts)
  const water = s.env.water + sampleRoots(s.field.water, p.x, p.z, roots) - (waterTakenMap(s).get(p.id) ?? 0); // shared with neighbours
  const nutr = 50 + sampleRoots(s.field.nutr, p.x, p.z, roots);
  const crowd = crowdMap(s).get(p.id) ?? 0;
  const wind = windAt(s.env, s.field, p.x, p.z).wind;
  // a range fit is 0.8 at the edge of what it bears and 0 at 30 beyond: only the part outside counts
  const beyond = (fit: number) => Math.max(0, Math.min(1, (0.8 - fit) / 0.8));
  const [lo, , hi] = needs.water;
  const causes: [StressCause, number][] = [
    ["Too dark", sun < needs.sun[1] ? beyond(rangeFit(needs.sun, sun)) : 0],
    ["Thirsty", water < lo ? beyond(rangeFit(needs.water, water)) : 0],
    ["Too wet", water > hi ? beyond(rangeFit(needs.water, water)) : 0],
    ["Hungry", Math.max(0, Math.min(1, (25 - nutr) / 25))],
    ["Crowded", Math.max(0, Math.min(1, (crowd - 0.8) / 0.8))],
    ["Windswept", 1 - windFit(needs.wind, wind)],
    // heat damage, only in a heatwave: from 15 below the most sun it bears, full at 25 past it (sun lovers bear more)
    ["Scorched", (s.heat ?? 0) * Math.max(0, Math.min(1, (sun - needs.sun[2] + 15) / 40))],
  ];
  const bad = causes.filter((c) => c[1] > 0.02).sort((a, b) => b[1] - a[1]);
  return { total: bad.reduce((a, c) => a + c[1], 0), causes: bad };
}

/** One step of `days` (played time, or the days away with `cap`). Returns the new stress map and the plants, with
 *  the ones it killed starting their decline. */
export function stressStep(s: GardenState, day: number, days: number, cap = 1): { stress: Record<number, number>; damage: Record<number, number>; steady: Record<number, number>; grewIn: Record<number, GrewIn>; plants: GardenPlant[] } {
  const stress: Record<number, number> = {};
  const damage: Record<number, number> = {};
  const steady: Record<number, number> = {};
  const grewIn: Record<number, GrewIn> = {};
  let plants = s.plants;
  for (const p of s.plants) {
    if (!isAlive(s, p, day) || p.cut !== undefined) continue;
    const before = s.stress[p.id] ?? 0;
    const { total, causes } = stressOf({ ...s, plants }, p);
    // Too little water slows growth (with or without death): until its first flower opens, a thirsty plant's age
    // runs slower, down to THIRST_SLOW of the pace when as dry as it gets. Done by moving sowDay on, as Prune does.
    const thirst = causes.find((c) => c[0] === "Thirsty")?.[1] ?? 0;
    if (thirst > 0) {
      if (day - p.sowDay < growUntil(s, p)) {
        const lag = days * Math.min(1, thirst) * (1 - THIRST_SLOW);
        plants = plants.map((q) => (q.id === p.id ? { ...q, sowDay: q.sowDay + lag } : q));
      }
    }
    // Regular watering: water kept in its range makes it steady, a dry or waterlogged spell undoes that
    const badWater = causes.some((c) => (c[0] === "Thirsty" || c[0] === "Too wet") && c[1] > 0.02);
    const st = Math.max(0, Math.min(1, (s.steady[p.id] ?? 0) + (badWater ? -days / STEADY_LOSE : days / STEADY_DAYS)));
    if (st > 0) steady[p.id] = st;
    // Growth memory: starts at the conditions it came up in; moves toward today's only while it grows
    const was = s.grewIn[p.id];
    const until = growUntil(s, p);
    if (!was) { const c = conditionsAt(s, p); grewIn[p.id] = { ...c, ...formUnder(s, p, c) }; }
    else if (day - p.sowDay < until && Math.floor(day) !== Math.floor(day - days)) {
      // once a day (not every quarter): fewer redraws, the same curve (days since the last update = 1)
      const now = conditionsAt(s, p), k = 1 - Math.exp(-Math.max(1, days) / Math.max(0.5, until * MEMORY_SPAN));
      const c = { sun: was.sun + (now.sun - was.sun) * k, water: was.water + (now.water - was.water) * k, wx: was.wx + (now.wx - was.wx) * k, wz: was.wz + (now.wz - was.wz) * k };
      // The grown form only adds up: it grows toward what today's conditions, crowding, soil and care allow, at the
      // memory's pace, but never back. What has grown stays; a poor spell (or a crowd, poor soil, Shade / Drier)
      // only stops it gaining. Thinning, feeding or caring lets it gain again while it still grows.
      const f = formUnder(s, p, { ...now });
      const up = (a: number | undefined, b: number) => (a === undefined ? b : a + Math.max(0, b - a) * k);
      grewIn[p.id] = { ...c, h: up(was.h, f.h), v: up(was.v, f.v), l: up(was.l, f.l), t: up(was.t, f.t) };
    } else grewIn[p.id] = was;
    // Snapped branches (irreversible): wind past what it bears can break a branch off a branched plant or tree,
    // more often on stiff stems; they don't grow back.
    const windHit = causes.find((c) => c[0] === "Windswept")?.[1] ?? 0;
    const kind = s.kinds[p.kind];
    if (windHit > 0.3 && kind && (kind.architecture.mode === "branched" || kind.architecture.mode === "tree")) {
      const most = Math.max(0, Math.round(kind.parts.stem.shape.branches) - 1);
      const stiff = 1 / Math.max(0.5, responseOf(kind).flex);
      if ((p.broken ?? 0) < most && Math.random() < (days / SNAP_DAYS) * windHit * stiff) {
        plants = plants.map((q) => (q.id === p.id ? { ...q, broken: (q.broken ?? 0) + 1 } : q));
      }
    }
    // Leaves blown off: wind past what it bears strips some (soft, floppy leaves hold on better); once a day, so
    // the plants array (and the view) changes seldom. They grow back slowly.
    if (Math.floor(day) !== Math.floor(day - days)) {
      const was = p.stripped ?? 0;
      const soft = kind ? Math.min(1.3, Math.max(0.6, 1 / Math.max(0.5, responseOf(kind).flex))) : 1;
      const lose = windHit > 0.3 ? STRIP_DAY * ((windHit - 0.3) / 0.7) * soft : 0;
      const grow = day - p.sowDay < until ? REGROW_DAY : REGROW_DAY / 4;
      const next = Math.max(0, Math.min(STRIP_MOST, was + lose - (lose ? 0 : grow)));
      if (Math.abs(next - was) > 1e-4) {
        const v = next < 0.01 ? undefined : Math.round(next * 1000) / 1000;
        plants = plants.map((q) => (q.id === p.id ? { ...q, stripped: v } : q));
      }
    }
    let now: number;
    let dmg = s.damage[p.id] ?? 0;
    if (!s.canDie) { now = Math.max(0, before - days / MEND_DAYS); dmg = Math.max(0, dmg - days / HEAL_DAYS); }
    else {
      const t = kindInfo(s.kinds[p.kind], s.env).timing;
      const young = day - p.sowDay < (t.germinate + t.vegetative) * 0.5 ? 1.3 : 1; // seedlings feel it more
      const hardy = 1 - STEADY_HARDY * st; // a steady plant weathers a bad spell longer
      now = total > 0.05 ? before + (Math.min(1.5, total) * young * hardy * days) / DIE_DAYS : before - days / MEND_DAYS;
      now = Math.max(0, Math.min(1, Math.max(before, cap), now));
      // Damage: built by stress past DAMAGE_FROM, mended once it is gone; its own hardiness and steadiness slow it
      const tough = hardinessOf(p) * (1 + 0.3 * st);
      // only while conditions are still bad: once fixed, the stress falls and no more harm is done
      const bad = total > 0.05;
      if (bad && now >= DAMAGE_FROM) {
        dmg += ((now - DAMAGE_FROM) / (1 - DAMAGE_FROM)) * (days / DAMAGE_DAYS) / tough;
        const worst = causes.slice().sort((a, b) => b[1] - a[1])[0]?.[0];
        if (worst) hurtBy.set(p.id, worst);
      }
      else if (!bad || now < WILT_FROM) dmg -= (days / HEAL_DAYS) * tough;
      dmg = Math.max(0, Math.min(1, dmg));
      // Death: a chance each day, growing with the damage (a fifth of it once the stress has eased); sure at full.
      // A plant that hasn't flowered yet takes no chance (owner, 2026-12-11: "decay should come last, not before
      // the bloom"): it dies young only at full damage, about DAMAGE_DAYS of the worst without a break, so a passing
      // spell of weather wilts and slows it but it grows on to flower; a garden set up badly still loses them.
      const flowered = day - p.sowDay >= until;
      const risk = dmg >= 1 ? 1 : !flowered ? 0 : 1 - (1 - (DIE_RISK * dmg * dmg * (bad && now >= WILT_FROM ? 1 : 0.15)) / tough) ** days;
      if (dmg > 0 && Math.random() < risk) {
        // dead of it: its decline begins now (withering, then litter), and it remembers why
        const age = day - p.sowDay;
        const died = hurtBy.get(p.id) ?? causes.slice().sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Thirsty";
        plants = plants.map((q) => (q.id === p.id ? { ...q, cut: age, died } : q));
        continue;
      }
    }
    if (now > 0) stress[p.id] = now;
    if (dmg > 0.001) damage[p.id] = dmg;
  }
  return { stress, damage, steady, grewIn, plants };
}
