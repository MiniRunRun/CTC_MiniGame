// Digital Garden 数字花园 state (zustand): the seed in hand, the plants sown on the ground, the garden clock and
// the global environment (sun 阳光 / irrigation 灌溉 / wind 风).
//
// Sowing snapshots the seed into a "kind" (one PlantSpec shared by every plant sown from it), so editing the seed
// afterwards only changes what is sown next. Each kind's family, needs and timing are worked out once per
// environment (kindInfo, cached): its lifespan in this garden = the family's life × how well the garden fits it
// (plant/environment.ts). Plants past their life + decline are removed by the clock.
import { create } from "zustand";
import { shapesOf, type PlantSpec } from "../plant/spec";
import { CLASSES, classify, needsOf, type ClassId, type PlantNeeds } from "../plant/taxonomy";
import { CLASS_TIMING, cycleDays } from "../plant/growth";
import { ENV_DEFAULT, fitOf, timingIn, type Environment, type Fit } from "../plant/environment";
import type { GrowthTiming } from "../plant/spec";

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
}

export type BrushMode = "sow" | "erase" | "look";
export interface Brush {
  mode: BrushMode;
  radius: number; // m
  density: number; // seeds per dab
}

/** Too many full plants slow the page down: each is a whole Flower Builder plant. */
export const MAX_PLANTS = 40;

interface GardenState {
  seed: PlantSpec;
  seedName: string;
  kinds: Record<string, PlantSpec>;
  plants: GardenPlant[];
  day: number;
  playing: boolean;
  speed: number; // garden days per second
  env: Environment;
  brush: Brush;
  setSeed: (spec: PlantSpec, name: string) => void;
  editSeed: (fn: (s: PlantSpec) => PlantSpec) => void;
  sow: (cx: number, cz: number) => void;
  erase: (cx: number, cz: number) => void;
  clear: () => void;
  setEnv: (patch: Partial<Environment>) => void;
  setBrush: (patch: Partial<Brush>) => void;
  setPlaying: (on: boolean) => void;
  setSpeed: (v: number) => void;
  tick: (dt: number) => void;
}

export interface KindInfo {
  classId: ClassId;
  needs: PlantNeeds;
  fit: Fit;
  timing: GrowthTiming;
  cycle: number; // days from sowing to gone
}

const infoCache = new WeakMap<PlantSpec, { env: Environment; info: KindInfo }>();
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
  const timing = timingIn(CLASS_TIMING[classId], fit);
  const info = { classId, needs, fit, timing, cycle: cycleDays(timing) };
  infoCache.set(spec, { env, info });
  return info;
}

/** Room each plant needs around it: taller plants spread wider. */
const spacingOf = (spec: PlantSpec) => Math.min(1.2, Math.max(0.16, spec.parts.stem.shape.length * 0.35));

let nextId = 1;
let lastSeed: PlantSpec | null = null;
let lastKind = "";

const START = CLASSES.find((c) => c.id === "asteraceae") ?? CLASSES[0];

export const useGarden = create<GardenState>((set, get) => ({
  seed: START.preset,
  seedName: START.zh,
  kinds: {},
  plants: [],
  day: 0,
  playing: true,
  speed: 10,
  env: ENV_DEFAULT,
  brush: { mode: "sow", radius: 0.6, density: 3 },
  setSeed: (spec, name) => set({ seed: spec, seedName: name }),
  editSeed: (fn) => set((s) => ({ seed: fn(s.seed) })),
  sow: (cx, cz) =>
    set((s) => {
      if (s.plants.length >= MAX_PLANTS) return s;
      let kinds = s.kinds;
      if (s.seed !== lastSeed || !kinds[lastKind]) {
        lastSeed = s.seed;
        lastKind = `k${nextId++}`;
        kinds = { ...kinds, [lastKind]: s.seed };
      }
      const gap = spacingOf(s.seed);
      const added: GardenPlant[] = [];
      const all = [...s.plants];
      const room = (x: number, z: number) =>
        all.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 >= Math.max(gap, spacingOf(kinds[p.kind] ?? s.seed)) ** 2 * 0.8);
      for (let tries = 0; tries < s.brush.density * 6 && added.length < s.brush.density; tries++) {
        if (all.length >= MAX_PLANTS) break;
        const a = Math.random() * Math.PI * 2;
        const r = s.brush.radius * Math.sqrt(Math.random());
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        if (Math.hypot(x, z) > GROUND_RADIUS - 0.2 || !room(x, z)) continue;
        const p = { id: nextId++, kind: lastKind, x, z, rot: Math.random() * Math.PI * 2, scale: 0.9 + Math.random() * 0.2, sowDay: s.day };
        added.push(p);
        all.push(p);
      }
      return added.length ? { kinds, plants: all } : { kinds };
    }),
  erase: (cx, cz) =>
    set((s) => {
      const r2 = s.brush.radius ** 2;
      const plants = s.plants.filter((p) => (p.x - cx) ** 2 + (p.z - cz) ** 2 > r2);
      return plants.length === s.plants.length ? s : { plants };
    }),
  clear: () => set({ plants: [], kinds: {} }),
  setEnv: (patch) => set((s) => ({ env: { ...s.env, ...patch } })),
  setBrush: (patch) => set((s) => ({ brush: { ...s.brush, ...patch } })),
  setPlaying: (on) => set({ playing: on }),
  setSpeed: (v) => set({ speed: v }),
  tick: (dt) => {
    const s = get();
    if (!s.playing) return;
    const day = s.day + dt * s.speed;
    // A plant starts declining when it reaches its life in this garden — or right now, if the garden just got worse
    // and it is already past it (so it withers away instead of vanishing). Once its decline is over it is gone
    // (and so are kinds nobody uses any more).
    let changed = false;
    const plants: GardenPlant[] = [];
    for (const p of s.plants) {
      const t = kindInfo(s.kinds[p.kind], s.env).timing;
      const age = day - p.sowDay;
      let q = p;
      if (p.cut === undefined && age >= t.life) (q = { ...p, cut: age }), (changed = true);
      if (q.cut !== undefined && age >= q.cut + t.decline) changed = true;
      else plants.push(q);
    }
    if (changed) {
      const used = new Set(plants.map((p) => p.kind));
      if (lastKind) used.add(lastKind);
      const kinds = Object.fromEntries(Object.entries(s.kinds).filter(([k]) => used.has(k)));
      set({ day, plants, kinds });
    } else set({ day });
  },
}));

export const GROUND_RADIUS = 5;
