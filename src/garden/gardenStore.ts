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
import { ENV_DEFAULT, fitOf, genesOf, rangeFit, timingIn, variedTiming, windFit, type Environment, type Fit } from "../plant/environment";
import type { GrowthTiming } from "../plant/spec";
import type { Blob } from "./colonize";
import { MARK, colorCode, emptyField, onPath, paintChannel, paintField, paintGrass, paintMound, paintPath, paintPebble, paintWind, ground, groundAt, sampleField, sampleRoots, shapeFx, spreadWater, sunAt, waterAt, windAt, type EnvField } from "./envField";
import { computeShapeFx } from "./shapeEffects";
import { echoOf, type ShapeMat } from "./shapeMaterials";
import { MOST_SCHOLARS } from "./scholar";
import { DRAW_STEP, hostOf, pathProp, strokeFrame, type GardenProp, type PropType } from "./props";
import { VINE_DEFAULT, type VineOptions } from "./vine";
import { VINE_DAYS } from "../plant/vineLayout";
import { rootsOf, spreadOf } from "../plant/roots";
import { addCare, careSeed, pulse, type Care } from "./care";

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
  /** Day its remains were cleaned away with Clean; until then a dead plant lies on the ground as litter. */
  cleared?: number;
  /** It has dropped its seed (self-sowing, care as the picture, layer 2), so it does it only once. */
  sowed?: boolean;
  /** Times it was cut back with Prune (Ecosystem design §7, 2026-12-10): each makes it bushier and a little lower. */
  pruned?: number;
  /** Trimmed (owner, 2026-12-15: "a trim tool, by brush or by box; the box trims them to one height"): the most it may
   *  stand, in metres as drawn. Lower plants are not changed; it stays through later Grows. */
  trim?: number;
  /** Came up from a neighbour's dropped seed, not sown by the player. */
  wild?: boolean;
  /** When it was sown by hand (ms): it grows in on screen over a few seconds (GardenView), as a drawn vine does. */
  born?: number;
  /** Sun, Water and Wind it has been given with the brushes (care.ts): shapes it for good. */
  care?: Care;
  /** Its start is already staggered (sown since 2026-12-09, or spread out once on load; play/gardenSave.ts). */
  staggered?: boolean;
  /** Care history (Styling by care, 2026-12-11): [age in days, quality 0 – 1, age, quality, …], a pair added each time
   *  its growing quality moves by a step (careQuality). Organs read the quality of the day they began to form. */
  qh?: number[];
  /** One growth cycle (2026-12-11): what becomes of it, decided when Grow starts it (startGrowth), and the age at
   *  which it stops (endAge). A dud never comes up; "die" withers, as a seedling or after it flowered (endAge), and falls; "seedling" stays one;
   *  "bloom" flowers and sets fruit, and holds there. */
  fate?: Fate;
  endAge?: number;
  /** Its care quality when Grow started it (0 – 1, with its own luck): sets its fate, size and Styling tier. */
  cq?: number;
  /** Real hours it stays in flower yet while the player is away (away.ts). */
  left?: number;
  /** Why it withered, when it did (owner, 2026-12-15: "tell the player why, so they know what to do"): the worst conditions
   *  where it stood, or "untended" (nothing wrong there, but too little Sun, Water and Feed given), or "luck". */
  why?: Why[];
}
export type Why = StressCause | "untended" | "luck";
export type Fate = "dud" | "die" | "seedling" | "bloom";

export type BrushMode = "mound" | "pebble" | "grass" | "path" | "sow" | "erase" | "clean" | "thin" | "prune" | "trim" | "look" | "select" | "shape" | "sun" | "water" | "irrigate" | "nutr" | "wind" | "prop" | "vine";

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
  /** Plant tool, Grass (ground cover, 2026-12-12): how dense (0 – 1; 0 rubs grass out) and how tall (m) it paints. */
  grassDensity?: number;
  /** Mound brush (Shape tool phase 3): the dome's height at its middle (m); sign + raises, − lowers. */
  moundHeight?: number;
  grassHeight?: number;
  /** Trim tool: by brush or by a box dragged out on the ground, and the height (m) it trims to. */
  trimHow?: "brush" | "box";
  trimTop?: number;
}

/** Digital Garden Light 光影: soft 柔光 (white daylight) or cinema 电影光 ("stage 3", scene/SceneLights.tsx). */
export interface GardenLight {
  mode: "soft" | "cinema";
  dark: number; // 0 – 1, how dark the shadow side gets
  warm: number; // 0 – 1, warm key / cool fill contrast
  env: number; // 0 – 2, Environment 环境光: × the room light from all around (1 = default)
}

/** Plant cap (owner, 2026-12-13: what didn't grow must not use it up, or the player is stuck half way). Only plants
 *  that grew up and flower (fate "bloom") count: they are what the garden costs to draw (docs/DECISIONS.md). Seeds
 *  waiting for Grow, seedlings that stayed small and withered plants take no place. */
export const MAX_PLANTS = 500; // was 200 (owner, 2026-12-15: "500 plants")
/** Grown plants and seeds waiting for Grow together: a Grow can't make more than this. */
const MAX_WITH_SEEDS = 750; // was 300: 1.5 × MAX_PLANTS
/** How full the garden is on its day: plants grown, seeds waiting for Grow, and how many more seeds fit. */
export function plantRoom(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): { grown: number; seeds: number; left: number } {
  let grown = 0, seeds = 0;
  for (const p of s.plants) {
    if (p.fate && p.fate !== "bloom") continue;
    if (!isAlive(s, p, s.day) && p.sowDay <= s.day) continue;
    if (p.fate) grown++;
    else seeds++;
  }
  return { grown, seeds, left: grown >= MAX_PLANTS ? 0 : Math.max(0, MAX_WITH_SEEDS - grown - seeds) };
}

/** Who a sown kind (= a species in the player garden) came from: its name and the player's flower id, if any. */
export interface KindMeta {
  name: string;
  flowerId?: string;
}

export interface GardenState {
  seed: PlantSpec;
  seedName: string;
  /** Mixed sowing (Cottage planting, 2026-12-10): Shift-picked flowers sown at random together with the seed. */
  mix: { spec: PlantSpec; name: string; id?: string }[];
  toggleMix: (spec: PlantSpec, name: string, id?: string) => void;
  /** The player's flower the seed came from (player site, src/play/); missing for family presets. */
  seedId?: string;
  kinds: Record<string, PlantSpec>;
  kindMeta: Record<string, KindMeta>;
  /** Player garden: the plants picked with the Select tool (painted over with its brush), growing or withered. */
  selected: number[];
  /** …and the objects and vines it picked (owner, 2026-12-15: "Select in Clear: pick anything, then delete it"). */
  pickedProps: number[];
  pickedVines: number[];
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
  /** Curved wall (2026-12-12): one wall along these ground points (garden x, z), at the Shape size. */
  addWall: (pts: [number, number][]) => void;
  /** `rot`: its turn (radians about Y); random if not given. */
  addProp: (x: number, y: number, z: number, rot?: number) => void;
  /** Draw (Shape tool, 2026-12-10): the stroke being drawn (garden x, y, z of the surface under the pointer), the
   *  tube's radius and arch height; `endDraw` turns the stroke into a tube shape. */
  drawing: number[] | null;
  tubeThick: number;
  /** A scholar's rock being drawn: how thick (m to each side). */
  rockThick: number;
  tubeRise: number;
  /** Shape → Rock → Group: a click sets three rocks (a main one and two smaller) instead of one. */
  rockGroup: boolean;
  /** Shape → Material for new shapes (shapeMaterials.ts); null = each type's default. */
  propMat: ShapeMat | null;
  /** Shape → Echo for new shapes: a garden flower's colour (hex) and name, or null. */
  propEcho: { tint: string; name: string } | null;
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
  /** Give all the grass there is the color in hand. */
  recolorGrass: () => void;
  /** Gives all the pebbles the color in hand. */
  recolorPebbles: () => void;
  clearField: (which: "sun" | "water" | "nutr" | "wind" | "chan" | "path" | "grass" | "pebble" | "height") => void;
  addBlob: (b: Blob) => void;
  undoBlob: () => void;
  clearDraft: () => void;
  /** Grow the drawn volume with the current seed. */
  growShape: () => void;
  removeShape: (id: number) => void;
  /** Light 光影 of the garden view (looks only; not part of the environment the plants live in). */
  light: GardenLight;
  setLight: (patch: Partial<GardenLight>) => void;
  /** Styling only while in bloom (garden/bloomStyle.ts); off = always, as before 2026-12-10. */
  bloomOnly: boolean;
  /** Styling comes with sun (care.ts, bloomStyle SUN_ORDER): a plant in no sun stays plain. */
  styleSun: boolean;
  /** Survival (Ecosystem design §4, 2026-12-10): each standing plant's stress 0 – 1 by id (stressStep). Kept apart
   *  from the plants so a small change doesn't redraw them. */
  stress: Record<number, number>;
  /** Regular watering (2026-12-10): each standing plant's steadiness 0 – 1 by id (stressStep). It builds while the
   *  water where it stands stays in its range and is lost when it goes thirsty or too wet. */
  steady: Record<number, number>;
  /** Scene switch "Plants can die": off = stress fades and nobody dies of it. */
  canDie: boolean;
  /** Ground cover's color (owner, 2026-12-12; garden/Grass.tsx): the color in hand; each patch keeps
   *  the one it was painted with (field.grassC, 2026-12-13). The sun and water shift it. */
  grassColor: string;
  /** The pebbles' color in hand (owner, 2026-12-14); each bed keeps the one it was painted with (field.pebbleC). */
  pebbleColor: string;
  setSeed: (spec: PlantSpec, name: string, id?: string) => void;
  /** Change a species (kind) in place: every plant sown from it updates. */
  editKind: (kind: string, fn: (s: PlantSpec) => PlantSpec) => void;
  setKindMeta: (kind: string, meta: KindMeta) => void;
  /** Set the plant selection (ids); an empty one lets go of the picked objects and vines too. */
  select: (ids: number[]) => void;
  /** Select tool's brush: add everything within the brush radius of (cx, cz): plants (growing, withered or still a
   *  seed), objects, vines. */
  selectAt: (cx: number, cz: number) => void;
  removePlants: (ids: number[]) => void;
  /** Delete everything picked with Select. */
  removePicked: () => void;
  /** Put back a saved garden (player site, play/gardenSave.ts). */
  restore: (saved: Pick<GardenState, "kinds" | "kindMeta" | "plants" | "day" | "env">) => void;
  editSeed: (fn: (s: PlantSpec) => PlantSpec) => void;
  sow: (cx: number, cz: number) => void;
  /** Area / Rows (plantPlan.ts): a plant at each point (or row by row, a mix going one kind per row). Planted grown,
   *  every one comes up (not seeds): the shape drawn is what you get. */
  plantPoints: (rows: [number, number][][]) => number;
  erase: (cx: number, cz: number) => void;
  /** Clean 清扫: take away the remains of these plants (Litter.tsx remainsUnder); living plants are never touched. */
  sweep: (ids: number[]) => void;
  /** Thin 疏苗: pull the most crowded plant under the brush (care as the picture, layer 2). */
  thin: (cx: number, cz: number) => void;
  /** Prune 修剪: cut back the plants under the brush that are budding or past it; they regrow and flower again. */
  cutBack: (cx: number, cz: number) => void;
  /** Trim: every plant (growing or still to come up) under the brush at (cx, cz), or inside the box from a to b, to
   *  brush.trimTop metres high at most. */
  trimAt: (cx: number, cz: number) => void;
  trimBox: (a: [number, number], b: [number, number]) => void;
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
const OPEN_SHARE = 0.55;
const MATURE_K = 1.6, DECAY_K = 0.35;
export function kindInfo(spec: PlantSpec, env: Environment): KindInfo {
  const c = infoCache.get(spec);
  if (c && c.env === env) return c.info;
  const { classId, needs } = needsInfo(spec);
  const fit = fitOf(needs, env);
  // The environment no longer shortens a life (owner, 2026-12-09: it shapes the plants instead): every plant lives
  // its family's full garden life. The timing is kept per spec, so moving a slider doesn't change it.
  let t = timingCache.get(spec);
  if (!t) {
    const base = timingIn(CLASS_TIMING[classId], { ...fit, life: 1 });
    // A longer mature time and a shorter decay (owner, 2026-12-11): from its first flower the plant stays at its
    // full form MATURE_K × as long, flowering longer too, and withers in DECAY_K of the time, then fades away.
    const F = base.germinate + base.vegetative + base.bud;
    // hold: one growth cycle (2026-12-11), flowers stay open and leaves green; each plant stops at its final state
    const timing = { ...base, life: F + (base.life - F) * MATURE_K, flowering: base.flowering * MATURE_K, bloom: base.bloom * MATURE_K, decline: base.decline * DECAY_K, hold: true };
    // A flower takes its time (owner, 2026-12-13): opening is about a third of what a Grow plays (GrowRun.tsx), some
    // 3 – 4 s, not the one day of 200 it is in nature, which was a twentieth of a second.
    const open = Math.max(base.open, OPEN_SHARE * (base.vegetative * 0.86 + timing.flowering));
    timing.life += open - base.open;
    timing.open = open;
    timingCache.set(spec, (t = { timing, cycle: cycleDays(timing) }));
  }
  const info = { classId, needs, fit, timing: t.timing, cycle: t.cycle };
  infoCache.set(spec, { env, info });
  return info;
}

/** Room each plant needs around it: taller plants spread wider. */
// Big crown plants (palms, bananas; 2026-12-10) need room for their crown: up to 2 m, by leaf length. Others unchanged.
// Closer together since 2026-12-13 (owner: "too small, plant them closer"): 0.28 × the height (was 0.35), crowns 0.7 ×
// the leaf (was 0.9).
export const spacingOf = (spec: PlantSpec) => bigCrown(spec)
  ? Math.min(1.6, Math.max(0.4, spec.parts.stem.shape.length * 0.28, spec.parts.leaves.shape.size * 0.7))
  : Math.min(1, Math.max(0.14, spec.parts.stem.shape.length * 0.28));

/**
 * How much larger a plant stands in the garden than in Construct (2026-12-13): most flowers are 0.3 – 0.6 m, which is
 * tiny on an 8 m bed. Small plants grow most (up to 3 ×), palms and other big foliage at most 1.25 ×; among the rest
 * a taller design is always still the taller plant. Drawing only: spacing, shade, roots and crowding keep the design's metres, so
 * larger plants fill the bed without hemming each other in.
 * All of them twice as large again since 2026-12-14 (owner: "still too small, everything × 2"): GARDEN_SCALE.
 */
const GARDEN_SCALE = 2;
// Less evening-out since 2026-12-15 (owner: "too many big ones, too few small ones; more variation in height"): small
// designs grow at most 2 × (was 3 ×) and less steeply (power 0.4, was 0.6), so a design's own height shows more.
export function gardenSize(spec: PlantSpec): number {
  const h = Math.max(0.1, spec.parts.stem.shape.length, spec.parts.leaves.shape.count > 0 ? spec.parts.leaves.shape.size : 0);
  return GARDEN_SCALE * Math.max(1, Math.min(bigCrown(spec) ? 1.25 : 2, 2.4 * Math.pow(0.6 / h, 0.4)));
}
/** How large one plant is drawn (2026-12-15, same wish): its kind's garden size times its own share, which is mostly small
 *  and now and then large. A plant's `scale` (0.8 – 1.25, its luck at sowing) is read as a place 0 – 1 and squared, so
 *  about half the plants come out at 0.45 – 0.7 ×, a quarter at 0.7 – 1 × and the last quarter at 1 – 1.5 ×.
 *  Drawing only, like gardenSize: spacing, shade, roots and crowding keep `scale`. Old gardens change too (no save change). */
export function drawnSize(p: Pick<GardenPlant, "scale">, spec: PlantSpec): number {
  const u = Math.min(1, Math.max(0, (p.scale - 0.8) / 0.45));
  return gardenSize(spec) * (0.45 + 1.05 * u * u);
}

let nextId = 1;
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
  pickedProps: [],
  pickedVines: [],
  plants: [],
  day: 0,
  hideShapes: false,
  playing: false, // the timeline waits for Play (owner, 2026-12-09: it shouldn't start playing by itself)
  speed: 10,
  afterJump: "stay",
  env: ENV_DEFAULT,
  brush: { mode: "sow", radius: 0.5, density: 6, spread: 1 },
  shapes: [],
  draft: [],
  props: [],
  vines: [],
  propType: "rock",
  propSize: 1,
  vineOptions: VINE_DEFAULT,
  addWall: (pts) =>
    set((s) => {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, size = s.propSize;
      const path = pts.flatMap(([x, z]) => [(x - cx) / size, 0, (z - cz) / size]);
      const id = Math.max(Date.now() % 1e9, ...s.props.map((q) => q.id + 3));
      return { props: [...s.props, { id, type: "wall" as const, x: cx, y: 0, z: cz, size, rot: 0, path, ...(s.propMat ? { mat: s.propMat } : {}), ...(s.propEcho ? { tint: s.propEcho.tint, echo: s.propEcho.name } : {}), born: s.day }] };
    }),
  addProp: (x, y, z, turn) =>
    set((s) => {
      // unique even when several are set in one millisecond (a group of three, quick clicks)
      y = Math.max(0, y - groundAt(x, z)); // a shape's height is above the ground under it (it rises with a mound)
      const id = Math.max(Date.now() % 1e9, ...s.props.map((q) => q.id + 3)), rot = turn ?? Math.random() * Math.PI * 2;
      if (s.propType === "rock" && s.rockGroup) {
        // a group of three (2026-12-12; Japanese stone setting: a main stone and two smaller ones, never in a row or
        // evenly spaced): the main one where clicked, the others around it on an uneven triangle
        const a = Math.random() * Math.PI * 2, S = s.propSize;
        const put = (k: number, d: number, ang: number, size: number) => ({ id: id + k, type: "rock" as const, x: x + Math.cos(ang) * d, y, z: z + Math.sin(ang) * d, size, rot: Math.random() * Math.PI * 2, seed: id + k, ...(s.propMat ? { mat: s.propMat } : {}), ...(s.propEcho ? { tint: s.propEcho.tint, echo: s.propEcho.name } : {}), born: s.day });
        return { props: [...s.props, put(0, 0, 0, S), put(1, S * 0.75, a, S * 0.62), put(2, S * 0.62, a + 2.1 + Math.random() * 0.6, S * 0.42)] };
      }
      return { props: [...s.props, { id, type: s.propType, x, y, z, size: s.propSize, rot, ...(s.propType === "rock" ? { seed: id } : {}), ...(s.propMat ? { mat: s.propMat } : {}), ...(s.propEcho ? { tint: s.propEcho.tint, echo: s.propEcho.name } : {}), born: s.day }] };
    }),
  drawing: null,
  tubeThick: 0.05,
  rockThick: 0.22,
  tubeRise: 0,
  rockGroup: false,
  propMat: null,
  propEcho: null,
  drawAt: (x, y, z) =>
    set((s) => {
      const d = s.drawing;
      if (!d && s.propType === "scholar" && s.props.filter((p) => p.type === "scholar").length >= MOST_SCHOLARS) return s;
      if (d && d.length >= 3) {
        const n = d.length;
        if (Math.hypot(x - d[n - 3], z - d[n - 1], y - d[n - 2]) < DRAW_STEP) return s;
      }
      return { drawing: d ? [...d, x, y, z] : [x, y, z] };
    }),
  endDraw: () =>
    set((s) => {
      if (!s.drawing) return s;
      const made = s.propType === "scholar" ? pathProp(s.drawing, s.rockThick, 0, "scholar") : pathProp(s.drawing, s.tubeThick, s.tubeRise);
      return made ? { drawing: null, props: [...s.props, { ...made, id: Date.now() % 1e9, ...(s.propMat ? { mat: s.propMat } : {}), ...(s.propEcho ? { tint: s.propEcho.tint, echo: s.propEcho.name } : {}), born: s.day }] } : { drawing: null };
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
      // Ground cover (2026-12-12): eases the grass toward the brush's Density and Height
      if (b.mode === "grass") { paintGrass(s.field, x, z, b.radius, b.grassDensity ?? 0.6, b.grassHeight ?? 0.12, s.grassColor); return { field: { ...s.field, v: s.field.v + 1 } }; }
      // Mound (Shape tool phase 3, 2026-12-12): raise a soft dome of ground, or lower it back toward the flat bed
      if (b.mode === "mound") { paintMound(s.field.height, x, z, b.radius, b.moundHeight ?? 0.4, (b.sign ?? 1) > 0); return { field: { ...s.field, v: s.field.v + 1 } }; }
      // Pebbles (Shape tool, 2026-12-12): a gravel bed eased toward the brush's density (0 rubs it out); like a path,
      // nothing grows on a thick one, so plants standing there are cleared away
      if (b.mode === "pebble") {
        const d = b.grassDensity ?? 0.7;
        paintPebble(s.field, x, z, b.radius, d, s.pebbleColor);
        const field = { ...s.field, v: s.field.v + 1 };
        if (d <= 0) return { field };
        const plants = s.plants.filter((p) => !onPath(field, p.x, p.z));
        return { field, ...(plants.length === s.plants.length ? {} : { plants, selected: s.selected.filter((id) => plants.some((p) => p.id === id)) }) };
      }
      // Path (owner, 2026-12-11): a disc as wide as Width; plants standing on it are cleared away
      if (b.mode === "path") {
        const erase = (b.sign ?? 1) < 0;
        paintPath(s.field.path, x, z, b.radius, erase);
        const field = { ...s.field, v: s.field.v + 1 };
        if (erase) return { field };
        const plants = s.plants.filter((p) => !onPath(field, p.x, p.z));
        return { field, ...(plants.length === s.plants.length ? {} : { plants, selected: s.selected.filter((id) => plants.some((p) => p.id === id)) }) };
      }
      if (b.mode !== "sun" && b.mode !== "water" && b.mode !== "nutr") return s;
      paintField(s.field[b.mode], x, z, b.radius, (b.sign ?? 1) * (b.strength ?? 0.5) * 12);
      paintField(s.field[MARK[b.mode]], x, z, b.radius, (b.sign ?? 1) * (b.strength ?? 0.5) * 5); // its full color takes several strokes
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
  recolorGrass: () =>
    set((s) => {
      const code = colorCode(s.grassColor), f = s.field;
      for (let i = 0; i < f.grass.length; i++) if (f.grass[i] > 0) f.grassC[i] = code;
      return { field: { ...f, v: f.v + 1 } };
    }),
  recolorPebbles: () =>
    set((s) => {
      const code = colorCode(s.pebbleColor), f = s.field;
      for (let i = 0; i < f.pebble.length; i++) if (f.pebble[i] > 0) f.pebbleC[i] = code;
      return { field: { ...f, v: f.v + 1 } };
    }),
  clearField: (which) =>
    set((s) => {
      if (which === "wind") { s.field.windX.fill(0); s.field.windZ.fill(0); }
      else if (which === "grass") { s.field.grass.fill(0); s.field.grassH.fill(0); s.field.grassC.fill(0); }
      else if (which === "pebble") { s.field.pebble.fill(0); s.field.pebbleC.fill(0); }
      else if (which === "height") s.field.height.fill(0);
      else { s.field[which].fill(0); if (which in MARK) s.field[MARK[which as keyof typeof MARK]].fill(0); }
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
  bloomOnly: false, // Styling shows = Always (owner, 2026-12-11: keep the designed colors, materials and patterns)
  styleSun: false,
  stress: {},
  steady: {},
  grassColor: "#9ee6c8",
  pebbleColor: "#ffffff",
  canDie: false, // off by default (owner, 2026-12-11): conditions shape the plants first; only age ends them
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
  select: (ids) => set(ids.length ? { selected: ids } : { selected: [], pickedProps: [], pickedVines: [] }),
  selectAt: (cx, cz) =>
    set((s) => {
      const r = s.brush.radius, r2 = r * r, near = (x: number, z: number, more = 0) => (x - cx) ** 2 + (z - cz) ** 2 <= (r + more) ** 2;
      // anything that shows: growing, a seed still to come up, or what is left of it after it withered
      const add = s.plants.filter((p) => !s.selected.includes(p.id) && (p.x - cx) ** 2 + (p.z - cz) ** 2 <= r2 && (isAlive(s, p, s.day) || p.sowDay > s.day || isLitter(s, p, s.day))).map((p) => p.id);
      const props = s.props.filter((p) => !s.pickedProps.includes(p.id) && near(p.x, p.z, p.size * 0.5)).map((p) => p.id);
      const vines = s.vines.filter((v) => {
        if (s.pickedVines.includes(v.id)) return false;
        const st = worldStroke(v, s.props);
        for (let i = 0; i < st.length; i += 6) if (near(st[i], st[i + 2])) return true;
        return false;
      }).map((v) => v.id);
      if (!add.length && !props.length && !vines.length) return s;
      return { selected: [...s.selected, ...add], pickedProps: [...s.pickedProps, ...props], pickedVines: [...s.pickedVines, ...vines] };
    }),
  removePicked: () =>
    set((s) => {
      const plants = new Set(s.selected), props = new Set(s.pickedProps), vines = new Set(s.pickedVines);
      return {
        plants: s.plants.filter((p) => !plants.has(p.id)),
        props: s.props.filter((p) => !props.has(p.id)),
        // a vine on a deleted object that was not picked itself stays where it is, in garden space (as removeProp)
        vines: s.vines.filter((v) => !vines.has(v.id)).map((v) => (v.host !== undefined && props.has(v.host) ? { ...v, stroke: worldStroke(v, s.props), host: undefined } : v)),
        selected: [], pickedProps: [], pickedVines: [],
        selProp: s.selProp !== null && props.has(s.selProp) ? null : s.selProp,
        selVine: s.selVine !== null && vines.has(s.selVine) ? null : s.selVine,
      };
    }),
  removePlants: (ids) => set((s) => ({ plants: s.plants.filter((p) => !ids.includes(p.id)), selected: s.selected.filter((id) => !ids.includes(id)) })),
  restore: (saved) => {
    // New ids must not clash with the restored ones.
    nextId = Math.max(nextId, ...saved.plants.map((p) => p.id + 1), ...Object.keys(saved.kinds).map((k) => Number(k.slice(1)) + 1).filter(Number.isFinite));
    lastSeed = null;
    set({ ...saved, ...mergeKinds(saved.kinds, saved.kindMeta, saved.plants), selected: [], pickedProps: [], pickedVines: [] });
  },
  editSeed: (fn) => set((s) => ({ seed: fn(s.seed) })),
  sow: (cx, cz) =>
    set((s) => {
      // standing now, or sown with a delay and still to come up (see "Staggered start" below)
      const living = s.plants.filter((p) => isAlive(s, p, s.day) || p.sowDay > s.day);
      let left = plantRoom(s).left;
      if (!left) return s;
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
          if (left <= 0) break;
          const pick = exact ? twin.pick : pool[Math.floor(Math.random() * pool.length)];
          const cycle = kindInfo(pick.spec, s.env).cycle * (b.spread ?? 1);
          const a = Math.random() * Math.PI * 2;
          const r = exact ? 0 : b.radius * (0.2 + 0.8 * (b.spread ?? 1)) * Math.sqrt(Math.random()); // Spread: from close together to the whole brush (owner, 2026-12-13)
          const x = ox + Math.cos(a) * r;
          const z = oz + Math.sin(a) * r;
          const room = hasRoom(living, kinds, pick.spec, x, z); // close is fine, on top of another is not
          if (Math.abs(x) > GROUND_HALF - 0.2 || Math.abs(z) > GROUND_HALF - 0.2 || !room) { if (exact) break; continue; }
          if (onPath(s.field, x, z)) continue; // nothing is sown on a path
          placed++;
          // Every seed is placed; whether it comes up is decided when Grow starts it (startGrowth, its fate).
          const kind = kindOf(pick.spec, pick.name, pick.id);
          const late = exact ? twin.late : Math.random();
          // mirrored twins face mirrored ways
          const rot = exact ? (ox === centres[0][0] ? twin.rot : 0.5 - twin.rot) * Math.PI * 2 : Math.random() * Math.PI * 2;
          // Sown as a seed (owner, 2026-12-11: Plant, then Grow): it grows when the player presses Grow. The stagger
          // (Spread) gives some a head start of up to half their germination, a dab as a whole and each seed, so a
          // bed comes up unevenly.
          const id = nextId++;
          const t = variedTiming(kindInfo(pick.spec, s.env).timing, genesOf(id)); // its own pace
          // size: 0.8 – 1.25 (was 0.9 – 1.1; individual variation, 2026-12-10)
          const p = { id, kind, x, z, rot, scale: 0.8 + (exact ? twin.luck : Math.random()) * 0.45, sowDay: s.day - (dabAt + late) * 0.25 * t.germinate * Math.min(1, cycle / Math.max(1, kindInfo(pick.spec, s.env).cycle)), staggered: true };
          added.push(p);
          living.push(p);
          left--;
        }
      }
      return added.length ? { kinds, kindMeta, plants: prune([...s.plants, ...added], kinds, s) } : { kinds, kindMeta };
    }),
  plantPoints: (rows) => {
    let placed = 0;
    set((s) => {
      const living = s.plants.filter((p) => isAlive(s, p, s.day) || p.sowDay > s.day);
      let left = plantRoom(s).left;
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
          if (left <= 0) return;
          if (Math.abs(x) > GROUND_HALF - 0.2 || Math.abs(z) > GROUND_HALF - 0.2) continue;
          if (onPath(s.field, x, z)) continue; // nothing is sown on a path
          const pick = rowPick ?? pool[Math.floor(Math.random() * pool.length)];
          if (!hasRoom(living, kinds, pick.spec, x, z)) continue;
          const id = nextId++;
          const t = variedTiming(kindInfo(pick.spec, s.env).timing, genesOf(id));
          const cycle = kindInfo(pick.spec, s.env).cycle * spread;
          const p: GardenPlant = { id, kind: kindOf(pick.spec, pick.name, pick.id), x, z, rot: Math.random() * Math.PI * 2, scale: 0.85 + Math.random() * 0.3,
            sowDay: s.day - Math.random() * 0.5 * t.germinate * Math.min(1, cycle / Math.max(1, kindInfo(pick.spec, s.env).cycle)), staggered: true }; // a seed (see above)
          added.push(p);
          living.push(p);
          left--;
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
      if (plants.some((p) => under(p) && isLitter(s, p, s.day))) {
        cleaned = true;
        plants = plants.map((p) => (under(p) && isLitter(s, p, s.day) ? { ...p, cleared: s.day } : p));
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
  sweep: (ids) =>
    set((s) => {
      const under = new Set(ids);
      if (!s.plants.some((p) => under.has(p.id) && isLitter(s, p, s.day))) return s;
      return { plants: s.plants.map((p) => (under.has(p.id) && isLitter(s, p, s.day) ? { ...p, cleared: s.day } : p)) };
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
  trimAt: (cx, cz) => trimWhere((p, r) => (p.x - cx) ** 2 + (p.z - cz) ** 2 <= r * r),
  trimBox: ([ax, az], [bx, bz]) => trimWhere((p) => p.x >= Math.min(ax, bx) && p.x <= Math.max(ax, bx) && p.z >= Math.min(az, bz) && p.z <= Math.max(az, bz)),
  clear: () => set({ plants: [], kinds: {}, kindMeta: {}, day: 0, selected: [], pickedProps: [], pickedVines: [] }),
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
  tick: (dt) => {
    const s = get();
    if (!s.playing) return;
    get().advance(dt * s.speed);
  },
  advance: (days) => {
    // in quarter-day steps, like ticks, so a long jump plays the same garden as playing it frame by frame
    // all steps first, then one change: every change has all plants look whether they are to be drawn anew
    const from = get();
    let s = from;
    for (let left = days; left > 1e-9; ) {
      const d = Math.min(0.25, left);
      left -= d;
      s = stepGarden(s, d);
    }
    if (s !== from) set({ day: s.day, plants: s.plants, field: s.field, stress: s.stress, steady: s.steady });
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

/** One step of garden time (tick / advance): plants settle, and every quarter day water runs, seeds sow, the soil
 *  and the plants' stress move on. */
function stepGarden(s: GardenState, days: number): GardenState {
  {
    let care: Partial<GardenState> = {};
    const dt = days, speedK = 1;
    const day = s.day + dt * speedK;
    let plants = settle(s.plants, s, s.day, day);
    // Watered ground dries as the days pass (envField.ts dryWater), in steps of a quarter day so the ground and the
    // plants aren't redrawn every frame.
    dryDays += dt * speedK;
    let field = s.field;
    const stepDays = dryDays;
    if (dryDays >= 0.25) {
      // Set up, then let it grow (owner, 2026-12-10): painted water is a lasting condition of the ground, like
      // the soil, not care to repeat. It doesn't dry, isn't drunk away and doesn't seep; it only runs along channels.
      const spread = spreadWater(s.field.water, s.field.chan, dryDays, false);
      if (spread) field = { ...s.field, v: s.field.v + 1 };
      dryDays = 0;
      plants = selfSow(plants, s, day); // also every quarter day
      if (soilStep(plants, s, day, stepDays)) field = { ...(field === s.field ? s.field : field), v: s.field.v + 1 };
      const st = stressStep({ ...s, plants }, day, stepDays);
      plants = st.plants;
      care = { stress: st.stress, steady: st.steady };
    }
    plants = holdFinal(plants, s, day);
    return { ...s, ...care, day, plants, field };
  }
}

// ── One growth cycle (owner, 2026-12-11) ──────────────────────────────────────────────────────────────────────────
// Grow starts every seed not yet started at once (startGrowth). How the conditions suit it where it stands (its
// comfort: no stress from dark, dry, wet, hunger, crowding, wind) decides how far it gets, with a little chance of
// its own: a poor spot leaves seeds that never come up or seedlings that wither, a middling one seedlings that stay
// small, a good one plants that flower and fruit. How much of its design it shows is care (organStyle). Each plant
// stops at its final state (holdFinal) and the garden stops when all have.
/** Care quality tiers (owner, 2026-12-11): below DUD it never comes up, below DIE it withers as a seedling, below
 *  STUNT it stays a seedling; above, it flowers: plain up to GOOD, partly styled up to GREAT, as designed above. An
 *  untended plant in a spot that suits it is about 0.3: on the edge between seedling and a plain flower. */
const DUD = 0.1, DIE = 0.18, STUNT = 0.3;
export const GOOD = 0.48, GREAT = 0.72;
/** Age at which a plant of `fate` stops (for "die": where its decline begins). */
export function fateEnd(t: GrowthTiming, fate: Fate): number {
  const E = t.germinate, V = t.vegetative, F = E + V;
  if (fate === "dud") return E * 0.9;
  if (fate === "die") return E + V * 0.15;
  if (fate === "seedling") return E + V * 0.22;
  return F + t.flowering + t.open + 1; // every flower open, the first fruits set
}
/** Chance that a plant withers although its spot would let it live (owner, 2026-12-14: "more withering, and much more
 *  without care"): by its care quality, most of the untended ones, few of the well cared-for. */
const WITHER: [number, number][] = [[0.18, 0.7], [0.3, 0.5], [GOOD, 0.22], [GREAT, 0.06], [1, 0.03]];
export function witherChance(q: number): number {
  if (q <= WITHER[0][0]) return WITHER[0][1];
  for (let i = 1; i < WITHER.length; i++) {
    const [a, u] = WITHER[i - 1], [b, v] = WITHER[i];
    if (q <= b) return u + ((v - u) * (q - a)) / (b - a);
  }
  return WITHER[WITHER.length - 1][1];
}
/** When such a plant begins to wither (age in days): some small, some half grown, most after they flowered. */
export function witherAge(t: GrowthTiming, r: number): number {
  const E = t.germinate, V = t.vegetative;
  return r < 0.2 ? E + V * (0.15 + r) : r < 0.4 ? E + V * (0.3 + 2.5 * (r - 0.2)) : fateEnd(t, "bloom");
}
/** Chance from the plant itself, so it is the same on every load. */
export const luckOf = (id: number, k: number) => Math.abs(Math.sin(id * 78.233 + k * 37.719 + 1.7) * 43758.5453) % 1;
/** A sown plant shows as its own little sprout until Grow (owner, 2026-12-12: "each flower's own sprout first", in place
 *  of the soil-and-seed marks): up, its seed leaves open and its first true leaves out. Grow carries on from there. */
export const sproutAge = (t: GrowthTiming) => t.germinate + t.vegetative * 0.14;
/** Start every plant Grow hasn't started yet: all from today (on from its sprout), each with its fate. */
export function startGrowth(): void {
  const s = useGarden.getState();
  let changed = false;
  const plants = s.plants.map((p) => {
    if (p.fate || !s.kinds[p.kind]) return p;
    changed = true;
    // its care quality (comfort × tending, careQuality) with a little luck of its own, ±0.08
    const u = (Math.abs(Math.sin(p.id * 91.7 + 3.1) * 43758.5453) % 1 - 0.5) * 0.16;
    const f = Math.max(0, Math.min(1, careQuality(s, p) + u));
    const lost = f >= DIE && luckOf(p.id, 1) < witherChance(f);
    const fate: Fate = f < DUD ? "dud" : f < DIE || lost ? "die" : f < STUNT ? "seedling" : "bloom";
    const t = timingOf(s, p), sprout = sproutAge(t);
    // why it won't make it: what is wrong where it stands; else too little care; else (cared for) bad luck
    const why: Why[] | undefined = fate === "dud" || fate === "die" ? (() => {
      const bad = worst(stressOf(s, p).causes);
      return bad.length ? bad : f < GOOD ? ["untended"] : ["luck"];
    })() : undefined;
    // a sprout that doesn't make it withers away during the run (its life ends now, then its decline)
    if (fate === "dud") return { ...p, sowDay: s.day - sprout, fate, endAge: sprout + t.decline, cut: sprout, qh: undefined, cq: f, why };
    return { ...p, sowDay: s.day - sprout, fate, endAge: lost ? witherAge(t, luckOf(p.id, 2)) : fateEnd(t, fate), cut: undefined, qh: undefined, cq: f, why };
  });
  if (changed) useGarden.setState({ plants });
}
/** Its conditions were too poor: it withers during Grow and leaves its remains on the ground. */
const withers = (p: GardenPlant) => p.fate === "die" || p.fate === "dud";
/** Days from today until every started plant is at its final state (a withering one: fallen). */
export function growthLeft(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): number {
  let left = 0;
  for (const p of s.plants) {
    if (!p.fate || p.endAge === undefined || !s.kinds[p.kind]) continue;
    // a withering one until it has fallen and its remains lie still (Litter.tsx)
    const end = withers(p) ? p.sowDay + (p.cut ?? p.endAge) + timingOf(s, p).decline : p.sowDay + p.endAge;
    left = Math.max(left, end - s.day);
  }
  return left;
}
/** Plants past their final state stay there (sowDay moves on, as Prune and thirst do). A withering one isn't held: it
 *  begins its decline at endAge, dries, falls and lies on the ground (isLitter); from then on it is no plant any more,
 *  so it takes no place in the garden (owner, 2026-12-13; until then it stood there dry for good). */
function holdFinal(plants: GardenPlant[], s: Pick<GardenState, "kinds" | "env">, day: number): GardenPlant[] {
  let out = plants;
  plants.forEach((p, i) => {
    if (!p.fate || p.endAge === undefined || !s.kinds[p.kind]) return;
    const age = day - p.sowDay;
    if (age <= p.endAge) return;
    if (withers(p)) {
      if (p.cut !== undefined) return;
      if (out === plants) out = plants.slice();
      out[i] = { ...p, cut: p.endAge };
      return;
    }
    if (out === plants) out = plants.slice();
    out[i] = { ...p, sowDay: day - p.endAge };
  });
  return out;
}

/** Garden days played since the water last dried (tick). Jumping on the timeline doesn't dry it: the field is
 *  today's ground, not a history. */
let dryDays = 0;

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
const ownTiming = new WeakMap<GrowthTiming, Map<number, GrowthTiming>>(); // asked for many times a step
export function timingOf(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): GrowthTiming {
  const base = kindInfo(s.kinds[p.kind], s.env).timing;
  let own = ownTiming.get(base);
  if (!own) ownTiming.set(base, (own = new Map()));
  let t = own.get(p.id);
  if (!t) own.set(p.id, (t = variedTiming(base, genesOf(p.id))));
  return t;
}
/** Age at which a plant's first flower opens: until then thirst slows it (stressStep). */
export function growUntil(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): number {
  const t = timingOf(s, p);
  return t.germinate + t.vegetative + t.bud;
}
export function endOf(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant): number {
  const t = timingOf(s, p);
  const end = p.sowDay + (p.cut ?? t.life) + t.decline;
  return p.pulled !== undefined ? Math.min(end, p.pulled) : end;
}
/** Share of remains that rot away by themselves (owner, 2026-12-15: "fallen leaves go only with Clean, never for no
 *  reason; a small part may rot"). Picked from the plant's id, so the same ones always rot. */
export const ROT_SHARE = 0.15;
export const rotsAway = (p: GardenPlant) => ((Math.sin(p.id * 12.9898) * 43758.5453) % 1 + 1) % 1 < ROT_SHARE;
/** Its remains lie on the ground on `day`: whatever ended (withered, pulled, or at the end of its life) stays until
 *  Clean takes it away (owner, 2026-12-15); only a few (rotsAway) rot into the soil over ROT_DAYS. */
export function isLitter(s: Pick<GardenState, "kinds" | "env">, p: GardenPlant, day: number): boolean {
  if (!s.kinds[p.kind]) return false;
  const end = endOf(s, p);
  return day >= end && (!rotsAway(p) || day < end + ROT_DAYS) && (p.cleared === undefined || day < p.cleared);
}
/** Days litter takes to rot away into the soil (Ecosystem design §5 / §8 Decomposition, 2026-12-10). */
export const ROT_DAYS = 10; // was 60 (owner, 2026-12-11)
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

/** Trim (useGarden trimAt / trimBox): the plants `inside` (given the brush radius) that stand or are still to come up
 *  get the brush's height as their most. */
export const TRIM_TOP = 0.6; // m, the height a trim starts at
function trimWhere(inside: (p: GardenPlant, r: number) => boolean) {
  useGarden.setState((s) => {
    const top = s.brush.trimTop ?? TRIM_TOP, r = s.brush.radius;
    let changed = false;
    const plants = s.plants.map((p) => {
      if (p.trim === top || !inside(p, r) || !(isAlive(s, p, s.day) || p.sowDay > s.day)) return p;
      changed = true;
      return { ...p, trim: top };
    });
    return changed ? { plants } : s;
  });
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
/** Seeds closer than this × their spacing are refused: plants of one kind would stand in each other (2026-12-13, was
 *  0.35 for all); different kinds still grow close, small ones under tall ones. */
const SOW_CLOSEST = 0.6, SOW_CLOSEST_MIXED = 0.35;
export function hasRoom(living: GardenPlant[], kinds: Record<string, PlantSpec>, spec: PlantSpec, x: number, z: number, k = 1): boolean {
  const gap = spacingOf(spec), own = sameKind(kinds, spec);
  return living.every((p) => {
    const r = Math.max(gap, spacingOf(kinds[p.kind] ?? spec)) * (p.kind === own ? SOW_CLOSEST : SOW_CLOSEST_MIXED) * k;
    return (p.x - x) ** 2 + (p.z - z) ** 2 >= r * r;
  });
}
/** Chance a seed comes up, from the water where it lands (global + painted): 90 – 100 %, 95 % at 50 (owner,
 *  2026-12-11; was 10 – 85 %). */
export function sproutChance(water: number): number {
  return Math.max(0.9, Math.min(1, 0.95 + ((water - 50) / 50) * 0.05));
}
/** How near a neighbour must be to crowd a plant, × their spacing (2026-12-13, was 1.5: a bed planted close, as the
 *  owner wants it, left most plants as seedlings; now standing close is fine and only standing in each other hurts). */
const CROWD_REACH = 0.9;
/** How much a neighbour of another kind counts toward crowding (1 = as much as one of its own kind). */
const MIXED_CROWD = 0.45;
/** Thin pulls only plants at least this crowded. */
const THIN_FROM = 0.15;

/**
 * How crowded each standing plant is (0 = room all round, 1+ = hemmed in): for each neighbour standing the same day
 * and nearer than CROWD_REACH × the larger of their two spacings, 1 − distance / reach is added. Cached per plants list, kinds
 * and whole day, so every plant reading it costs one lookup. Rounded to 0.05 so tiny changes don't redraw plants.
 */
/** While Grow plays (play/GrowRun.tsx) conditions change a little in every step and would have every plant drawn anew in
 *  every picture. So the neighbour maps below are made once per garden day then, and each plant looks at its conditions
 *  when its turn comes, once in `every` pictures (GardenView useTurn). */
export const calm = { on: false, tick: 0, every: 1 };
let crowdCache: { plants: GardenPlant[]; kinds: Record<string, PlantSpec>; day: number; map: Map<number, number> } | null = null;
export function crowdMap(s: Pick<GardenState, "plants" | "kinds" | "env" | "day">): Map<number, number> {
  const day = Math.floor(s.day);
  if (crowdCache && (calm.on || crowdCache.plants === s.plants) && crowdCache.kinds === s.kinds && crowdCache.day === day) return crowdCache.map;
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
  if (waterCache && (calm.on || waterCache.plants === s.plants) && waterCache.kinds === s.kinds && waterCache.day === day) return waterCache.map;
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
    if (p.sowed || p.fate || !s.kinds[p.kind]) return false; // one growth cycle: no seeding itself
    const end = endOf(s, p);
    if (end > day || end < day - SOW_WINDOW) return false;
    const t = kindInfo(s.kinds[p.kind], s.env).timing;
    return end - p.sowDay >= t.germinate + t.vegetative + t.flowering * 0.5; // it flowered and set seed
  });
  if (!ready.length) return plants;
  const living = plants.filter((p) => isAlive(s, p, day) || p.sowDay > day);
  let left = plantRoom({ ...s, plants, day }).left;
  const added: GardenPlant[] = [];
  for (const parent of ready) {
    const spec = s.kinds[parent.kind];
    const gap = spacingOf(spec), end = endOf(s, parent);
    // how it spreads comes from its form (plant/roots.ts): wind-blown seed, dropped seed, offsets, spores
    const how = spreadOf(spec);
    const drops = how.count[0] + Math.floor(Math.random() * (how.count[1] - how.count[0] + 1));
    const wind = windAt(s.env, s.field, parent.x, parent.z);
    const wa = (wind.windDir * Math.PI) / 180, blow = Math.min(1, wind.wind / 60);
    for (let i = 0; i < drops && left > 0; i++) {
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
      if (!hasRoom(living, s.kinds, spec, x, z, how.mode === "offsets" ? 0.6 : 1)) continue;
      const wet = s.env.water + waterAt(s.field, x, z);
      if (how.wet && wet < 55) continue; // spores need wet ground
      if (Math.random() >= Math.min(1, sproutChance(wet) * how.sprout)) continue;
      const p: GardenPlant = { id: nextId++, kind: parent.kind, x, z, rot: Math.random() * Math.PI * 2, scale: 0.85 + Math.random() * 0.25,
        sowDay: end + 5 + Math.random() * 25, staggered: true, wild: true };
      added.push(p);
      living.push(p);
      left--;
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
    } else if (isLitter(s, p, day)) {
      const end = endOf(s, p);
      if (day >= end + ROT_DAYS) continue; // it has given back what it had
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
  if (shadeCache && (calm.on || shadeCache.plants === s.plants) && shadeCache.kinds === s.kinds && shadeCache.day === day && shadeCache.sunDir === sunDir) return shadeCache.map;
  const up = s.plants.map((p) => { const h = heightOf(s, p, day); return { p, h, sh: shadowOf(sunDir, p.x, p.z, h) }; }).filter((u) => u.h > 0);
  const map = new Map<number, number>();
  for (const a of up) {
    let shade = 0;
    for (const b of up) {
      if (b === a || b.h <= a.h * 1.1) continue;
      const sh = b.sh;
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
export type StressCause = "Too dark" | "Thirsty" | "Too wet" | "Hungry" | "Crowded" | "Windswept";
/** The one or two conditions that count most (worst first), for telling the player why a plant withered. */
const worst = (causes: [StressCause, number][]): StressCause[] => causes.filter((c, i) => c[1] > 0.1 && (i === 0 || c[1] > 0.5 * causes[0][1])).slice(0, 2).map((c) => c[0]);

/** How bad each condition is where the plant stands (0 fine … 1 as bad as it gets), the worst first. */
export function stressOf(s: Pick<GardenState, "plants" | "kinds" | "env" | "field" | "day">, p: GardenPlant): { total: number; causes: [StressCause, number][] } {
  const kind = s.kinds[p.kind];
  if (!kind) return { total: 0, causes: [] };
  const needs = needsInfo(kind).needs;
  const sun = s.env.sun + sunAt(s.field, p.x, p.z) - (shadeMap(s).get(p.id) ?? 0) * SHADE_SUN;
  const roots = rootsOf(kind); // what its roots reach (plant/roots.ts)
  const water = s.env.water + sampleRoots(s.field.water, p.x, p.z, roots) + (shapeFx.any ? sampleField(shapeFx.water, p.x, p.z) : 0) - (waterTakenMap(s).get(p.id) ?? 0); // shared with neighbours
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
  ];
  const bad = causes.filter((c) => c[1] > 0.02).sort((a, b) => b[1] - a[1]);
  return { total: bad.reduce((a, c) => a + c[1], 0), causes: bad };
}

/** One step of `days` (played time, or the days away with `cap`). Returns the new stress map and the plants, with
 *  the ones it killed starting their decline. */
export function stressStep(s: GardenState, day: number, days: number, cap = 1): { stress: Record<number, number>; steady: Record<number, number>; plants: GardenPlant[] } {
  const stress: Record<number, number> = {};
  const steady: Record<number, number> = {};
  let plants = s.plants;
  const here = { ...s }; // one copy for all, not two for every plant
  for (const p of s.plants) {
    if (!isAlive(s, p, day) || p.cut !== undefined) continue;
    const was = s.stress[p.id] ?? 0;
    const { total, causes } = stressOf(here, p);
    // Too little water slows growth (with or without death): until its first flower opens, a thirsty plant's age
    // runs slower, down to THIRST_SLOW of the pace when as dry as it gets. Done by moving sowDay on, as Prune does.
    const thirst = p.fate ? 0 : causes.find((c) => c[0] === "Thirsty")?.[1] ?? 0; // a fated plant's pace is set
    if (thirst > 0) {
      if (day - p.sowDay < growUntil(s, p)) {
        const lag = days * Math.min(1, thirst) * (1 - THIRST_SLOW);
        here.plants = plants = plants.map((q) => (q.id === p.id ? { ...q, sowDay: q.sowDay + lag } : q));
      }
    }
    // Regular watering: water kept in its range makes it steady, a dry or waterlogged spell undoes that
    const badWater = causes.some((c) => (c[0] === "Thirsty" || c[0] === "Too wet") && c[1] > 0.02);
    const st = Math.max(0, Math.min(1, (s.steady[p.id] ?? 0) + (badWater ? -days / STEADY_LOSE : days / STEADY_DAYS)));
    if (st > 0) steady[p.id] = st;
    let now: number;
    if (!s.canDie) now = Math.max(0, was - days / MEND_DAYS);
    else {
      const t = kindInfo(s.kinds[p.kind], s.env).timing;
      const young = day - p.sowDay < (t.germinate + t.vegetative) * 0.5 ? 1.3 : 1; // seedlings feel it more
      const hardy = 1 - STEADY_HARDY * st; // a steady plant weathers a bad spell longer
      now = total > 0.05 ? was + (Math.min(1.5, total) * young * hardy * days) / DIE_DAYS : was - days / MEND_DAYS;
      now = Math.max(0, Math.min(Math.max(was, cap), now));
    }
    if (now >= 1) {
      // dead of it: its decline begins now (the same as a plant reaching its life)
      const age = day - p.sowDay;
      const why: Why[] = worst(causes).length ? worst(causes) : ["untended"];
      here.plants = plants = plants.map((q) => (q.id === p.id ? { ...q, cut: age, why } : q));
      continue;
    }
    if (now > 0) stress[p.id] = now;
    // Care history: its growing quality now, kept when it has moved a step
    const q = careQuality(here, p, total);
    const h = p.qh;
    if (!h || h[h.length - 1] !== q) here.plants = plants = plants.map((x) => (x.id === p.id ? { ...x, qh: [...(x.qh ?? []), Math.round((day - p.sowDay) * 100) / 100, q] } : x)); // by its age: holding it (holdFinal) moves sowDay
  }
  return { stress, steady, plants };
}

// ── Styling by care (owner, 2026-12-11) ──────────────────────────────────────────────────────────────────────────
// The plant designed in Construct is its full potential. How much of its Styling each new organ comes out with
// depends on how well the plant is growing when that organ begins to form: its comfort (no stress from too little
// sun or water, too much water, hunger, crowding, wind) times how well it is tended (sun, water and feed given with
// the brushes, painted on the ground or onto the plant). Untended it grows mostly plain; well tended, as designed.
/** Painted value (0 – LIMIT 50) that counts as fully tended. */
const TENDED = 30;
/** Growing quality 0 – 1 (steps of 0.05) of plant `p` now; `stress` = its stressOf total, if known. */
export function careQuality(s: Pick<GardenState, "plants" | "kinds" | "env" | "field" | "day">, p: GardenPlant, stress?: number): number {
  const total = stress ?? stressOf(s, p).total;
  const comfort = 1 - 0.7 * Math.min(1, total); // bad conditions cost up to 70 %
  const c = p.care;
  const cl = (v: number) => Math.max(0, Math.min(1, v));
  const sun = cl((sunAt(s.field, p.x, p.z) + 40 * Math.max(0, c?.sun ?? 0)) / TENDED);
  // water counts as fully given at half as much (more soon makes it too wet: comfort)
  const water = cl((waterAt(s.field, p.x, p.z) + 40 * Math.max(0, c?.water ?? 0)) / (TENDED / 2));
  const feed = cl(sampleField(s.field.nutr, p.x, p.z) / TENDED);
  const tended = 0.35 * sun + 0.35 * water + 0.3 * feed;
  return Math.round(comfort * (0.3 + 0.7 * tended) * 20) / 20;
}
/** Its growing quality at age `age` (days since sowing), from its care history (the first one before it). */
export function qualityOn(p: GardenPlant, age: number, now = 0.3): number {
  const h = p.qh;
  if (!h || !h.length) return now;
  let q = h[1];
  for (let i = 0; i < h.length && h[i] <= age; i += 2) q = h[i + 1];
  return q;
}
/** How much of its Styling an organ came out with (0 – 1), from the plant's quality when it began to form (`born`,
 *  days since sowing), in clear tiers (owner, 2026-12-11: "make the difference between care levels stronger"):
 *  below GOOD plain, GOOD – GREAT partly (about a quarter to three quarters of the petals, a little chance of its
 *  own per organ, `seed`), from GREAT all of it. The plant's own luck at Grow (cq) shifts it the same way. */
export function organStyle(p: GardenPlant, seed: number, born: number): number {
  const q = Math.max(0, Math.min(1, qualityOn(p, born) + (p.cq !== undefined ? p.cq - qualityOn(p, 0) : 0)));
  if (q < GOOD) return 0;
  if (q >= GREAT) return 1;
  const u = Math.abs(Math.sin((p.id * 7.13 + seed) * 12.9898) * 43758.5453) % 1;
  return Math.max(0.15, Math.min(0.85, 0.25 + ((q - GOOD) / (GREAT - GOOD)) * 0.5 + (u - 0.5) * 0.2));
}
/** Size and abundance by care (owner, 2026-12-11): a plain grower small and sparse, a well cared-for one tall,
 *  lush, with more and bigger flowers. 1 at quality 0.5. */
export function careVigor(q: number): { size: number; count: number; flower: number } {
  const k = Math.max(0, Math.min(1, q)) - 0.5;
  return { size: 1 + k * 0.6, count: 1 + k * 1.1, flower: 1 + k * 0.7 };
}

// ── Shape effects (Shape tool phase 2, 2026-12-12) ──────────────────────────────────────────────────────────────
// Keep envField's shapeFx in step with the shapes, the pebbles and the sun and wind directions (shapeEffects.ts).
// Subscribed here, before any view, so a view reading sunAt / waterAt / windAt in the same update sees the new one.
let fxSeen: { props: GardenProp[]; pebble: number; sunDir: number; windDir: number } | null = null;
function pebbleSum(a: Float32Array | undefined, b?: Float32Array): number {
  let h = 0;
  if (a) for (let i = 0; i < a.length; i++) if (a[i] > 0) h = (h * 31 + i * 7 + Math.round(a[i] * 50)) | 0;
  if (b) for (let i = 0; i < b.length; i++) if (b[i] > 0) h = (h * 37 + i * 11 + Math.round(b[i] * 200)) | 0;
  return h;
}
function syncShapeFx(s: GardenState) {
  if (fxSeen && fxSeen.props === s.props && fxSeen.sunDir === s.env.sunDir && fxSeen.windDir === s.env.windDir) {
    const ps = pebbleSum(s.field.pebble, s.field.height);
    if (ps === fxSeen.pebble) return;
    fxSeen.pebble = ps;
  } else fxSeen = { props: s.props, pebble: pebbleSum(s.field.pebble, s.field.height), sunDir: s.env.sunDir, windDir: s.env.windDir };
  // the ground's height, for code without the store (shapes standing on a mound)
  if (s.field.height) { ground.h.set(s.field.height); ground.half = GROUND_HALF; ground.any = s.field.height.some((v) => v > 0); ground.v++; }
  computeShapeFx(s.props, s.field.pebble, GROUND_HALF, s.env.sunDir, s.env.windDir, s.field.height);
}
let fxField: EnvField | null = null;
useGarden.subscribe((s) => {
  // the pebble layer is painted in place: look at it only when the field changed
  if (fxSeen && fxSeen.props === s.props && fxSeen.sunDir === s.env.sunDir && fxSeen.windDir === s.env.windDir && fxField === s.field) return;
  fxField = s.field;
  syncShapeFx(s);
});
syncShapeFx(useGarden.getState());

/** The colours of the flowers in the garden (shapeMaterials echoOf), most planted first, as one string (stable for
 *  selectors): Terrazzo's chips and the Echo choices. */
export function gardenPalette(s: Pick<GardenState, "plants" | "kinds" | "kindMeta">): string {
  const count = new Map<string, number>();
  for (const p of s.plants) count.set(p.kind, (count.get(p.kind) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => (s.kinds[k] ? `${k}=${echoOf(s.kinds[k] as never)}` : "")).filter(Boolean).join(",");
}
