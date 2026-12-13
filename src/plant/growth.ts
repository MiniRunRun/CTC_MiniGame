// Growing State 生长状态 (docs/GROWTH_RESEARCH.md): the plant on one day of its life, sowing → germination → seedling
// → vegetative → flowering → fruiting → decline → dead.
//
// Every organ (stem element, leaf, cotyledon, bud, flower, fruit, root) has a birth day and grows along its own
// S-curve — the Beta growth function (Yin et al. 2003): zero growth rate at the start and the end of a fixed period.
// Organs are born one after another (plastochron): stem elements and their leaves from the bottom up, flowers in
// inflorescence order. The stem is the sum of its internodes, so it grows from the top, like in time-lapse video.
// Layout (layout.ts) asks a Grower for each organ's state; on the last day the plant is exactly the designed one.
// Pure logic, no three.js.
import type { GrowthSpec, GrowthTiming, PlantShapes } from "./spec";
import { classify, type ClassId } from "./taxonomy";

/** Beta growth function, normalised: x = time / duration (0 → 1), tm = when it grows fastest (0 – 1). */
/** Stable 0 – 1 random number for organ `seed`, channel `k` (per-organ variation: timing, size, tint). */
export function hash01(seed: number, k: number): number {
  const x = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Opening "pop": an underdamped spring's step response (VegetationGeneratorThreeJS bloom spring), written out so the
 * day slider can jump anywhere. Rises fast, overshoots ~12% at x ≈ 0.35, settles by x ≈ 1.
 */
export function springIn(x: number): number {
  if (x <= 0) return 0;
  const k = 6, w = 9;
  return 1 - Math.exp(-k * x) * (Math.cos(w * x) + (k / w) * Math.sin(w * x));
}

/** Organ size from its bud: a fast burst, then a slow settle, 1 − (1 − x)³ (VegetationGeneratorThreeJS growEase). */
export function easeOut(x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const r = 1 - x;
  return 1 - r * r * r;
}

export function beta(x: number, tm = 0.5): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  return (1 + (1 - x) / (1 - tm)) * Math.pow(x, 1 / (1 - tm));
}

// Rough per-class timing in days. Cucurbitaceae (zucchini), Solanaceae (jalapeño / potato) are read from the owner's
// time-lapse video (youtube QYMPB9Wkw6s, Day counter on screen); the rest are estimates to calibrate later.
const T = (germinate: number, vegetative: number, internode: number, leaf: number, bud: number, open: number, bloom: number,
  flowering: number, fruit: number, life: number, decline: number): GrowthTiming =>
  ({ germinate, vegetative, internode, leaf, bud, open, bloom, flowering, fruit, life, decline });
export const CLASS_TIMING: Record<ClassId, GrowthTiming> = {
  cucurbitaceae: T(9, 41, 6, 10, 6, 0.5, 1, 25, 20, 95, 20), // zucchini: up day 9, flowers day 50, fruit to day 81
  solanaceae: T(11, 87, 8, 12, 8, 1, 3, 40, 35, 180, 30), // jalapeño: up day 11, flowers ~day 98, fruit ~day 134–148
  asteraceae: T(7, 60, 6, 10, 12, 2, 10, 20, 25, 120, 20),
  lamiaceae: T(10, 70, 6, 10, 8, 1, 4, 30, 20, 150, 25),
  rosaceae: T(21, 120, 10, 14, 14, 1, 4, 30, 60, 300, 40),
  liliaceae: T(14, 50, 4, 14, 14, 2, 7, 10, 30, 110, 25),
  araceae: T(21, 240, 20, 25, 20, 3, 10, 30, 60, 400, 60),
  poaceae: T(6, 50, 5, 8, 7, 0.2, 2, 10, 30, 110, 20),
  orchidaceae: T(60, 400, 30, 40, 30, 3, 60, 30, 120, 700, 60),
  ferns: T(30, 120, 10, 20, 10, 1, 5, 10, 20, 365, 60),
  cactaceae: T(14, 700, 60, 30, 20, 1, 2, 20, 60, 1200, 120),
  crassulaceae: T(10, 300, 20, 20, 14, 2, 10, 20, 30, 700, 90),
  brassicaceae: T(5, 150, 6, 12, 10, 1, 4, 25, 30, 220, 25), // kale
  asparagaceae: T(30, 700, 30, 40, 20, 1, 5, 15, 40, 1000, 120), // snake plant
  lauraceae: T(30, 1500, 15, 20, 30, 1, 2, 30, 200, 2500, 200), // avocado
  moraceae: T(20, 1000, 12, 20, 30, 3, 5, 30, 120, 2000, 200), // jackfruit
  arecaceae: T(60, 1500, 40, 60, 40, 2, 5, 30, 150, 2500, 200), // snake fruit
  // big foliage (2026-12-10), estimates: a banana flowers in ~9 months and its bunch ripens in ~3 more; the others
  // are slow (bird of paradise flowers after a few years, a cycad after many)
  musaceae: T(20, 240, 12, 12, 30, 3, 15, 40, 90, 420, 60), // banana
  strelitziaceae: T(45, 900, 30, 30, 40, 4, 20, 60, 120, 1600, 150), // bird of paradise
  cycadaceae: T(90, 2000, 60, 60, 60, 5, 30, 30, 240, 3000, 300), // sago cycad: the cone
  cyatheaceae: T(40, 500, 30, 25, 10, 1, 5, 10, 20, 2200, 200), // tree fern
};

/** Timing fields for the panels: label and slider range (days). */
export const TIMING_FIELDS: { key: keyof GrowthTiming; en: string; zh: string; max: number }[] = [
  { key: "germinate", en: "Germination", zh: "发芽出土", max: 90 },
  { key: "vegetative", en: "Leafy growth → first flower", zh: "营养生长到开花", max: 2000 },
  { key: "internode", en: "Internode stretch", zh: "节间伸长", max: 90 },
  { key: "leaf", en: "Leaf grows & unfolds", zh: "叶片长大展开", max: 90 },
  { key: "bud", en: "Bud swells", zh: "花蕾膨大", max: 60 },
  { key: "open", en: "Flower opens", zh: "花开放", max: 10 },
  { key: "bloom", en: "Flower lasts", zh: "花期", max: 90 },
  { key: "flowering", en: "Flowers spread over", zh: "花序开放跨度", max: 120 },
  { key: "fruit", en: "Fruit grows", zh: "果实生长", max: 300 },
  { key: "life", en: "Life before decline", zh: "开始衰老", max: 3000 },
  { key: "decline", en: "Decline → dead", zh: "衰老到枯死", max: 300 },
];

/** The timing in use: the closest plant class's, or the owner's edited one. */
export function timingOf(growth: GrowthSpec, shapes: PlantShapes): { timing: GrowthTiming; classId: ClassId } {
  const classId = classify(shapes)[0].cls.id;
  return { timing: growth.auto ? CLASS_TIMING[classId] : growth.timing, classId };
}

export const cycleDays = (t: GrowthTiming) => t.life + t.decline;

export const STAGES = [
  { en: "Seed", zh: "种子" },
  { en: "Germinating", zh: "发芽" },
  { en: "Seedling", zh: "幼苗" },
  { en: "Leafy growth", zh: "营养生长" },
  { en: "Flowering", zh: "开花" },
  { en: "Fruiting", zh: "结果" },
  { en: "Declining", zh: "衰老" },
  { en: "Dead", zh: "枯死" },
];

/** Life stage index into STAGES. */
export function stageOf(t: GrowthTiming, day: number): number {
  const E = t.germinate, F = E + t.vegetative;
  if (day < E * 0.3) return 0;
  if (day < E) return 1;
  if (day < E + t.vegetative * 0.25) return 2;
  if (day < F - t.bud) return 3;
  if (day < F + t.flowering + t.open + t.bloom && day < t.life) return 4;
  if (day < t.life) return 5;
  if (day < t.life + t.decline) return 6;
  return 7;
}

export interface FlowerState {
  size: number; // 0 (not yet) → 1; a bud first, then the open flower
  open: number; // 0 closed bud → 1 fully open
  petals: number; // 1 → 0 as the petals wilt and drop
  wither: number; // 0 fresh → 1 dry and brown
  /** Scatter death only: 0 → 1 as the petals let go and blow away (assemble.ts flies each one). */
  blow?: number;
  /** The day this flower's petals start to fade (wilt / drop, or blow away in scatter death). */
  fadeAt?: number;
  /** Day its bud starts to form (see OrganState.born). */
  born?: number;
}
export interface LeafState {
  size: number;
  unfold: number; // 0 folded up against the stem → 1 at its designed angle
  wither: number;
}
export interface OrganState {
  size: number;
  wither: number;
  /** Day the organ starts to form (garden Styling by care, 2026-12-11: it is styled or plain from then on). */
  born?: number;
}

/** Answers "how is this organ on this day" for layout.ts. */
export interface Grower {
  day: number;
  timing: GrowthTiming;
  /** Grown height of the stem point at final fraction f (0 base → 1 tip), as a fraction of the final length. */
  stemAt: (f: number) => number;
  stemLength: number; // stemAt(1)
  thickness: number; // stem thickness, fraction of the designed one
  /** Day the stem element at final fraction f starts to grow (its node and leaves are born then). */
  bornAt: (f: number) => number;
  /** Branch / limb starting at stem fraction f: grown length fraction. */
  branch: (f: number) => number;
  leaf: (born: number) => LeafState;
  /** rank 0 = opens first → 1 = opens last; `delay` (days) shifts this one organ (per-organ variation). */
  flower: (rank: number, delay?: number) => FlowerState;
  bud: (rank: number, delay?: number) => OrganState; // the plant's unopened buds
  fruit: (rank: number, delay?: number) => OrganState;
  cotyledons: { size: number; open: number; wither: number };
  seed: number; // seed size (0 = gone)
  root: number; // root length, fraction of full
  underground: number; // 0 → 1: the hypocotyl climbing from the seed to the soil surface
  hook: number; // 1 = hooked over (cotyledons pointing down) → 0 straight
  wither: number; // whole plant: 0 → 1 dry
  droop: number; // whole plant: 0 → 1 collapsed
  /** Scatter death: 0 → 1 as the whole plant dissolves in place, top first (scene/dissolve.ts). */
  dissolve?: number;
  cotNode: number; // final stem fraction of the cotyledon node (top of the hypocotyl)
}

const N = 48;

/** How the plant dies: wither 枯萎 (dries brown and droops) or scatter 飘散 (yellows while its petals blow away,
 *  then dissolves standing upright; Codrops "Still"). */
export type DeathStyle = "wither" | "scatter";

/**
 * The plant on `day`. Scatter death, owner 2026-12-09 (third version): yellowing while the petals blow away, then the
 * plant dissolves; no withering droop ("不要枯萎弯腰了": the stem and leaves don't bend down).
 *   1. Yellowing + petals blowing (from the end of life): the plant yellows to dry, and at the same time each
 *      flower's petals let go a few at a time and the wind carries them off while they dissolve (assemble.ts,
 *      dissolve.ts), over `blowDays`. A flower that faded before the end of life goes at its own fade day; the rest
 *      from the end of life, upper ones a little later. Petals stay on (no dropping) until they blow.
 *   2. Dissolving: from `dryEnd` (45 % into the decline) the dry plant, still standing upright, dissolves where it
 *      stands from the top down (`dissolve` 0 → 1) and is gone by the end of the decline.
 * Things that only happen once (cotyledons dropping, the seed emptying, old leaves yellowing) stay.
 * `blowDays` = how many days one flower takes to blow away (Plant.tsx makes it ~3 s of Play); default 30 % of the
 * decline.
 */
export function makeGrower(t: GrowthTiming, day: number, stemLength: number, death: DeathStyle = "scatter", blowDays?: number): Grower {
  if (death !== "scatter") return growerAt(t, day, stemLength);
  const dryEnd = t.life + t.decline * 0.45;
  const blowFor = Math.max(0.2, blowDays ?? t.decline * 0.3);
  const blowOf = (rank: number, fadeAt?: number) => {
    // hold (garden, one growth cycle): petals never let go. The garden stops on its last picture, so petals on their
    // way would hang in the air for good (2026-12-13).
    if (t.hold) return 0;
    const start = Math.min(fadeAt ?? Infinity, t.life + rank * t.decline * 0.03);
    return Math.min(1, Math.max(0, (day - start) / blowFor));
  };
  // petals stay on the flower (petals 1) until they blow away
  const keep = (a: FlowerState, rank: number): FlowerState => ({ ...a, petals: 1, blow: blowOf(rank, a.fadeAt) });
  // yellowing runs on a decline 45 % as long, so the plant is fully dry by `dryEnd`; it never droops
  const tDry = { ...t, decline: t.decline * 0.45 };
  if (day <= dryEnd) {
    const g = growerAt(tDry, day, stemLength);
    return { ...g, droop: 0, flower: (rank, delay) => keep(g.flower(rank, delay), rank) };
  }
  const dry = growerAt(tDry, dryEnd, stemLength); // the plant dried out: it stays like that while it dissolves
  const now = growerAt(t, day, stemLength); // only for each flower's fade day
  const rest = Math.max(0.1, t.life + t.decline - dryEnd);
  return {
    ...dry,
    droop: 0,
    dissolve: smooth(Math.min(1, Math.max(0, (day - dryEnd) / rest))),
    day, // circumnutation phase keeps running
    flower: (rank, delay) => ({ ...dry.flower(rank, delay), petals: 1, blow: blowOf(rank, now.flower(rank, delay).fadeAt) }),
  };
}

const smooth = (x: number) => x * x * (3 - 2 * x);

function growerAt(t: GrowthTiming, day: number, stemLength: number): Grower {
  const E = t.germinate;
  const F = E + t.vegetative;
  const cotNode = Math.min(0.15, Math.max(0.02, 0.03 / Math.max(0.05, stemLength)));
  const bornAt = (f: number) => (f <= cotNode ? E : E + ((f - cotNode) / (1 - cotNode)) * t.vegetative * 0.9); // hypocotyl stretches up after emergence
  const grow = (f: number) => beta((day - bornAt(f)) / Math.max(0.1, f <= cotNode ? E * 0.4 + 1 : t.internode), 0.45);
  // Stem = sum of internodes: H(f) = ∫ grown(u) du over [0, f]; cumulative table.
  const H = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) H[i] = H[i - 1] + (grow((i - 0.5) / N) / N);
  const stemAt = (f: number) => {
    const x = Math.min(1, Math.max(0, f)) * N, i = Math.min(N - 1, Math.floor(x));
    return H[i] + (H[i + 1] - H[i]) * (x - i);
  };
  const wither = beta((day - t.life) / Math.max(0.1, t.decline), 0.4);
  const droop = Math.pow(beta((day - t.life - t.decline * 0.3) / Math.max(0.1, t.decline * 0.7)), 1.5);
  const late = (from: number, dur: number) => beta((day - from) / Math.max(0.1, dur));

  const leaf = (born: number): LeafState => {
    // Size bursts out of the bud (ease-out); unfolding lags behind it, so a young leaf is already big but still folded.
    const size = easeOut((day - born) / Math.max(0.1, t.leaf * 1.2));
    const unfold = beta((day - born - t.leaf * 0.1) / Math.max(0.1, t.leaf * 0.6));
    // Old leaves yellow before the whole plant does (lower leaves first), then everything in the decline.
    const old = t.hold ? 0 : late(born + t.leaf + (t.life - E) * 0.75, t.leaf * 2);
    return { size, unfold, wither: Math.max(wither, old) };
  };
  const flower = (rank: number, delay = 0): FlowerState => {
    const o = F + rank * t.flowering + delay; // opening starts
    const budStart = o - t.bud;
    // A plant whose life ends first (a short-lived one in a poor garden, plant/environment.ts) never opens this one.
    if (day < budStart || budStart >= t.life) return { size: 0, open: 0, petals: 1, wither: 0, born: budStart };
    // The bud swells to ~half size; on opening the flower pops to full size (spring overshoot) as it opens.
    const x = (day - o) / Math.max(0.05, t.open);
    const size = 0.2 + 0.3 * easeOut((day - budStart) / Math.max(0.1, t.bud)) + 0.5 * springIn(x * 0.8);
    const open = Math.min(1.08, springIn(x * 0.7) * 0.6 + beta(x) * 0.4);
    const fade = o + t.open + t.bloom;
    // hold: an opened flower stays open (one growth cycle: what has bloomed doesn't wither)
    const w = t.hold ? 0 : late(fade - t.bloom * 0.15, Math.max(0.5, t.bloom * 0.4));
    const petals = t.hold ? 1 : 1 - late(fade, Math.max(0.5, t.bloom * 0.5));
    return { size, open, petals, wither: Math.max(wither, w), fadeAt: fade, born: budStart };
  };
  const fruit = (rank: number, delay = 0): OrganState => {
    const start = F + t.open + t.bloom + rank * t.flowering + delay;
    if (start - t.open - t.bloom - t.bud >= t.life) return { size: 0, wither: 0, born: start }; // its flower never came
    return { size: easeOut((day - start) / Math.max(0.1, t.fruit)), wither: wither * 0.7, born: start };
  };
  const bud = (rank: number, delay = 0): OrganState => {
    const start = F - t.bud + rank * t.flowering * 0.5 + delay;
    if (start >= t.life) return { size: 0, wither: 0, born: start };
    const s = easeOut((day - start) / Math.max(0.1, t.bud));
    return { size: s, wither, born: start };
  };
  const cotWither = late(E + t.vegetative * 0.45, t.leaf * 1.5);
  const cotyledons = {
    size: day < E * 0.45 ? 0 : (0.45 + 0.55 * beta((day - E) / Math.max(0.1, t.leaf * 0.6))) * (1 - late(E + t.vegetative * 0.45 + t.leaf * 1.5, t.leaf)),
    open: beta((day - E * 1.05) / Math.max(0.1, E * 0.25 + 1)),
    wither: Math.max(wither, cotWither),
  };
  return {
    day,
    timing: t,
    stemAt,
    stemLength: stemAt(1),
    thickness: 0.3 + 0.7 * beta((day - E) / Math.max(0.1, t.vegetative + t.flowering)),
    bornAt,
    branch: (f: number) => beta((day - bornAt(f)) / Math.max(0.1, t.internode * 4), 0.45),
    leaf,
    flower,
    bud,
    fruit,
    cotyledons,
    seed: day < E ? 1 : 1 - 0.6 * late(E, E * 0.5 + 2),
    root: 0.35 * late(E * 0.3, E * 0.7) + 0.65 * late(E, t.vegetative * 0.6),
    underground: late(E * 0.45, E * 0.55),
    hook: 1 - late(E, E * 0.25 + 1),
    wither,
    droop,
    cotNode,
  };
}

/** Seed size and sowing depth for a plant whose stem is `stemLength` long (meters). */
export const seedSize = (stemLength: number) => Math.min(0.02, Math.max(0.004, stemLength * 0.012));
export const sowDepth = (stemLength: number) => seedSize(stemLength) * 2.5;
export const cotyledonSize = (stemLength: number) => Math.min(0.05, Math.max(0.012, stemLength * 0.05));
