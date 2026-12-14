// Digital Garden 数字花园 3D view: a white world (owner's choice: no soil, no grass; since 2026-12-10 a white bed slab on a blue-white sky), an invisible
// flat floor that only catches the plants' shadows and the brush, a brush ring that follows the pointer, and every
// sown plant drawn with the Flower Builder's own plant renderer (scene/Plant.tsx PlantView), grown to its own age.
//   Left drag on the floor → sow 播种 / erase 擦除 with the brush (Look 视角 mode: left drag orbits instead)
//   Right drag             → orbit,  wheel → zoom
// The sun setting dims or brightens the lights (and the shadows), the background stays white.
// Light 光影 → Cinema swaps the white daylight for the "stage 3" light (scene/SceneLights.tsx) and, when every sown
// kind is Natural / Pearl, the photo finish (PhotoPost: crevice darkening, vignette, grain; no depth of field).
import { PictureTaker } from "./picture";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { Canvas, flushSync, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useShallow } from "zustand/react/shallow";
import { OrbitControls } from "@react-three/drei";
import { PlantClockContext, PlantView, type OrganStyle, type PlantClip, type PlantDriver } from "../scene/Plant";
import { BatchContext, GardenBatcher } from "../scene/gardenBatch";
import { GARDEN_SAT } from "../scene/batchPatch";
import PhotoPost from "../scene/PhotoPost";
import Motes from "./Motes";
import Shapes from "./ShapeView";
import FieldOverlay from "./FieldOverlay";
import Props, { Vines } from "./VineView";
import { isDrawn, propMeshes, ROW_BUILD } from "./props";
import { GLOW_GREEN, GLOW_OPACITY, glowTexture, snap } from "./brushGlow";
import { careBloom, careLook, careStep, hump, pulses } from "./care";
import { groundAt, sampleField, sunAt as fieldSunAt, waterAt, windAt } from "./envField";
import { CinemaLights, ENV_SOFT, SoftEnvironment } from "../scene/SceneLights";
import type { PlantSpec } from "../plant/spec";
import Litter, { remainsUnder } from "./Litter";
import Grass from "./Grass";
import Pebbles from "./Pebbles";
import { buildSkirt, heightMask, moundMaterials, useGroundAt, useGroundGeometry, useGroundKey } from "./terrain";
import { isShrub, keeps, outlineShape, spanAt, topiaryAt, topiaryOf } from "./topiary";
import TopiaryShapes from "./TopiaryShapes";
import { bloomDay, inBloom, quietParts, styledParts } from "./bloomStyle";
import { encodeFade, FadeContext, type Fade } from "../scene/fade";
/** Seconds the cross-fade between a plant's plain look and its Styling takes. */
const FADE_S = 2.2;
import { bloomLook, crowdLook, genesOf, lookOf, nutrientLook, prunedLook, saturationOf, stressedLook, swayOf, variedLook, variedTiming } from "../plant/environment";
import { responseOf } from "../plant/response";
import { calm, crowdMap, waterTakenMap, SHADE_SUN, shadeMap, STEADY_BLOOM, WILT_FROM, GROUND_HALF, GROUND_RADIUS, careVigor, isAlive, kindInfo, gardenSize, organStyle, spacingOf, sproutAge, useGarden, type GardenPlant } from "./gardenStore";
import { areaPoints, rowPoints, type Pt } from "./plantPlan";
import { gardenParts } from "./gardenParts";

/**
 * Pointer breeze (owner, 2026-12-09, after digitalgarden.si): moving the pointer over the garden is like a hand
 * brushing through it. Where the pointer is on the floor (Bed) and how fast it moves; every plant within ~1 m leans
 * away from it, more the faster it passes, and springs back with a little bounce. The gust fades out in ~0.5 s.
 */
const BREEZE_R = 0.9; // m
const breeze = { x: 0, z: 0, vx: 0, vz: 0, gust: 0, on: false, t: 0 };
export function moveBreeze(x: number, z: number) {
  const now = performance.now() / 1000;
  const dt = Math.max(1 / 240, Math.min(0.2, now - breeze.t));
  if (breeze.on) {
    const vx = (x - breeze.x) / dt, vz = (z - breeze.z) / dt;
    breeze.vx = breeze.vx * 0.6 + vx * 0.4;
    breeze.vz = breeze.vz * 0.6 + vz * 0.4;
    breeze.gust = Math.min(1.5, breeze.gust + Math.hypot(x - breeze.x, z - breeze.z) * 1.2);
  }
  breeze.x = x; breeze.z = z; breeze.t = now; breeze.on = true;
}
function BreezeDecay() {
  useFrame((_, dt) => {
    const f = Math.exp(-Math.min(dt, 0.1) / 0.25);
    breeze.gust *= f;
    breeze.vx *= f;
    breeze.vz *= f;
  });
  return null;
}

/** One sown plant: the kind's spec on this plant's own day (stepped, so it rebuilds ~60 times over its life). */
// Smooth sowing (owner, 2026-12-09: "sowing stutters"):
// 1. A Fused part is melted on a 3D grid, and its cost grows with detail³. A plant with the owner's Fused petals
//    (detail 40) took 26–36 ms to build, 13–21 ms at 26. Garden plants are small on screen, so the garden melts on a
//    grid of at most GARDEN_DETAIL.
// 2. New plants aren't all built in the frame they're sown (a dab sows several): each waits in BUILD_QUEUE, and one
//    is let in per frame (two while a long line is waiting, e.g. a garden loading).
const BUILD_QUEUE: (() => void)[] = [];
/** Let it grow calculates ahead and takes keyframes (play/GrowRun.tsx): while `on`, every plant catches up at once
 *  (no frame budget, every waiting plant built), since nobody watches those frames. */
export const catchUp = { on: false };
/** Every plant drawn at the garden's day and none waiting to be built (a keyframe can be taken). */
export function gardenSettled(): boolean {
  if (BUILD_QUEUE.length) return false;
  const day = useGarden.getState().day;
  for (const e of SHOWN) if (Math.abs(targetDay(e, day) - e.day) / Math.max(1, e.cycle) > MIN_LAG) return false;
  return true;
}
function BuildQueue() {
  useFrame(() => {
    for (let n = catchUp.on ? BUILD_QUEUE.length : BUILD_QUEUE.length > 20 ? 2 : 1; n > 0 && BUILD_QUEUE.length; n--) BUILD_QUEUE.shift()!();
  });
  return null;
}
function useBuildTurn() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const go = () => setReady(true);
    BUILD_QUEUE.push(go);
    return () => { const i = BUILD_QUEUE.indexOf(go); if (i >= 0) BUILD_QUEUE.splice(i, 1); };
  }, []);
  return ready;
}

// 4. Shaders ahead of time (owner, 2026-12-09, "yes, pre-compile"): the first time a flower kind appeared, its
//    shaders compiled mid-stroke (frames of 170–280 ms). SeedWarmup keeps the seed in hand mounted at a few ages
//    (sprout, growing, bloom, decline) on a layer the camera never draws, and compiles them with compileAsync (the
//    GPU driver works in parallel where it can) as soon as the seed is picked. They stay mounted while that seed is
//    in hand: three.js frees a program once no material uses it, so unmounting them would throw the work away.
const WARM_LAYER = 31;
let compiling = 0;
/** Shaders are still being made ahead of time (Grow waits for them, play/GrowRun.tsx). */
export const warming = () => compiling > 0 || (warmDraw.on && undrawn > 0);
/** On while a wait is expected (a screen loading, Grow getting ready): the warm-up may draw its plants once, far below the
 *  garden. Only a real drawing makes the shadow shaders too, and it holds the page for a moment. */
export const warmDraw = { on: false };
let undrawn = 0, drawnIn = -1;
/** The seed in hand, and the kinds that have yet to grow: Grow finds them ready (2026-12-14). */
const WARM_KINDS = 6;
function SeedWarmup() {
  const seed = useGarden((s) => s.seed);
  const ids = useGarden(useShallow((s) => {
    const out = new Set<string>();
    for (const p of s.plants) {
      if (out.size >= WARM_KINDS) break;
      if (s.kinds[p.kind] && s.kinds[p.kind] !== seed && (!p.fate || s.day - p.sowDay < (p.endAge ?? 0))) out.add(p.kind);
    }
    return [...out];
  }));
  const kinds = useGarden.getState().kinds;
  return <><KindWarmup seed={seed} />{ids.map((id) => kinds[id] && <KindWarmup key={id} seed={kinds[id]} />)}</>;
}
/** The shadow shaders of everything in `g`, side by side like the others: compileAsync alone leaves them out, and the first
 *  picture then made them one after the other with the page stuck (up to 5 s, 2026-12-14). Set up as three's shadow pass
 *  sets them up, so it finds them ready. */
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
function compileShadows(gl: THREE.WebGLRenderer, g: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  const casts = new THREE.Group(), made: THREE.InstancedMesh[] = [];
  g.traverse((o) => {
    const m = o as THREE.Mesh, own = m.customDepthMaterial, mat = m.material as THREE.Material;
    if (!m.isMesh || !m.castShadow || !own || Array.isArray(m.material)) return;
    own.side = mat.shadowSide ?? SHADOW_SIDE[mat.side];
    const c = (m as THREE.InstancedMesh).isInstancedMesh ? new THREE.InstancedMesh(m.geometry, own, 1) : new THREE.Mesh(m.geometry, own);
    if (c instanceof THREE.InstancedMesh) made.push(c);
    casts.add(c);
  });
  const target = new THREE.WebGLRenderTarget(1, 1), was = gl.getRenderTarget();
  gl.setRenderTarget(target);
  const cut = gl.clippingPlanes;
  gl.clippingPlanes = []; // the shadow pass doesn't cut; with the garden's plane these would be other programs than it uses
  const wait = gl.compileAsync(casts, camera, scene);
  gl.clippingPlanes = cut;
  gl.setRenderTarget(was);
  return wait.finally(() => { target.dispose(); made.forEach((m) => m.dispose()); });
}
function KindWarmup({ seed }: { seed: PlantSpec }) {
  const env = useGarden((s) => s.env);
  const { gl, camera, scene } = useThree();
  const specs = useMemo(() => {
    const { timing, cycle } = kindInfo(seed, env);
    const parts = gardenParts(seed.parts);
    // organs come out styled or plain (organStyle below)
    const plain = gardenParts(styledParts(seed.parts, 0));
    return [timing.life * 0.3, bloomDay(timing), timing.life * 0.7, timing.life + timing.decline * 0.5].flatMap((day) => [parts, plain].map<PlantSpec>((look) => ({
      ...seed,
      parts: look,
      growth: { ...seed.growth, on: true, auto: false, timing, day, speed: cycle / 10, underground: false },
    })));
  }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps
  // drivers, so they are drawn the garden's way (stems in the shader, Plant.tsx) and those shaders get compiled
  const drivers = useMemo<PlantDriver[]>(() => specs.map((sp) => ({ day: sp.growth.day })), [specs]);
  const group = useRef<THREE.Group>(null);
  // never drawn: every piece on the warm layer, also pieces that mount a little later
  const step = useRef<"make" | "draw" | "done">("make");
  const layer = (n: number) => group.current?.traverse((o) => o.layers.set(n));
  const hide = () => layer(WARM_LAYER);
  useLayoutEffect(hide);
  useFrame(({ clock }) => {
    // the clock, not the renderer's count of pictures: that starts at 0 again with every visit and stands still while a screen
    // loads, so the second visit waited until the time was up (9 s, 2026-12-14)
    if (step.current !== "draw" || !warmDraw.on || drawnIn === clock.elapsedTime) return hide();
    drawnIn = clock.elapsedTime; // one kind a picture, so the wait can end in between
    layer(0); // this one picture
    step.current = "done";
    undrawn--;
  });
  useEffect(() => { undrawn++; return () => { if (step.current !== "done") undrawn--; step.current = "make"; }; }, []);
  // Its own garden batcher, so the batched shaders the garden will draw this seed with get compiled (they share the
  // garden's materials). The batches appear on the next frame, so compile a moment after mounting.
  const batcher = useMemo(() => new GardenBatcher(), []);
  useEffect(() => {
    const id = setTimeout(() => {
      const g = group.current;
      if (!g) return;
      hide();
      compiling++;
      Promise.all([gl.compileAsync(g, camera, scene), compileShadows(gl, g, camera, scene)]).catch(() => {}).then(() => { compiling--; if (step.current === "make") step.current = "draw"; });
    }, 150);
    return () => clearTimeout(id);
  }, [specs, gl, camera, scene]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <group ref={group} position={[0, -500, 0]}>
      <BatchContext.Provider value={batcher}>
        {specs.map((sp, i) => <PlantView key={i} spec={sp} driver={drivers[i]} />)}
        <BatchRunner batcher={batcher} />
      </BatchContext.Provider>
    </group>
  );
}

// 5. Smooth growth (owner, 2026-12-09: "why so choppy, like a gif"): a plant used to redraw its growth only 60
//    times in its whole life (every ~2.5 days), so the time-lapse ran at ~10 redraws a second, and plants of a kind
//    sown together all jumped in the same frame. Now a scheduler redraws, each frame, the plants whose shown day is
//    furthest behind the garden's day (measured in parts of their own life), one small batch at a time with
//    flushSync so the cost is measured, until GROWTH_BUDGET ms are spent. A few plants update every frame; a big
//    garden shares the budget, the most behind first.
interface Shown { sowDay: number; cycle: number; day: number; born?: number; set: (d: number) => void }
/** A plant sown by hand grows in over this many seconds, from a seed to its age today, slow in and slow out. */
const GROW_IN = 4;
function targetDay(e: Shown, day: number): number {
  const age = Math.max(0, day - e.sowDay);
  if (e.born === undefined) return age;
  const t = (Date.now() - e.born) / 1000 / GROW_IN;
  if (t >= 1 || t < 0) { e.born = undefined; return age; }
  return age * t * t * (3 - 2 * t);
}
const SHOWN = new Set<Shown>();
const GROWTH_BUDGET = 6; // ms per frame (82 plants in a 30 s time-lapse: 19 fps before, 33–37 fps with this)
const MIN_LAG = 0.002; // of a life: below this a plant is up to date (≈ 0.3 day for a 150-day life)
/** Below this bloom quality (plant/environment.ts genes.bloom) a plant stays plain, with no Styling. */
const POOR_BLOOM = 0.5;
function GrowthScheduler() {
  useFrame(() => {
    const day = useGarden.getState().day;
    const late: [number, Shown][] = [];
    for (const e of SHOWN) {
      const lag = Math.abs(targetDay(e, day) - e.day) / Math.max(1, e.cycle);
      if (lag > MIN_LAG) late.push([lag, e]);
    }
    if (!late.length) return;
    late.sort((a, b) => b[0] - a[0]);
    const t0 = performance.now();
    const budget = catchUp.on ? Infinity : GROWTH_BUDGET;
    for (let i = 0; i < late.length && performance.now() - t0 < budget; i += 2) {
      flushSync(() => {
        for (const [, e] of late.slice(i, i + 2)) {
          e.day = targetDay(e, day);
          e.set(e.day);
        }
      });
    }
  });
  return null;
}
/** The plant's driver (PlantDriver): the scheduler moves its day, and PlantView grows it without a re-render. */
function useShownDay(p: GardenPlant, cycle: number, sprout: number): PlantDriver {
  // not started by Grow yet: shown as its own sprout (gardenStore sproutAge), grown in when just sown
  const sowDay = p.fate ? p.sowDay : Math.min(p.sowDay, useGarden.getState().day - sprout);
  // sown by hand just now: starts as a seed and grows in (the scheduler eases it to its age)
  const fresh = p.born !== undefined && Date.now() - p.born < GROW_IN * 1000;
  const driver = useMemo<PlantDriver>(() => ({ day: fresh ? 0 : Math.max(0, useGarden.getState().day - sowDay) }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const entry = useRef<Shown | null>(null);
  entry.current ??= { sowDay, cycle, day: driver.day, born: fresh ? p.born : undefined, set: (d) => (driver.apply ? driver.apply(d) : (driver.day = d)) };
  entry.current.cycle = cycle;
  entry.current.sowDay = sowDay;
  useEffect(() => {
    const e = entry.current!;
    SHOWN.add(e);
    return () => { SHOWN.delete(e); };
  }, []);
  return driver;
}

// 3. memo: a plant only re-renders when it changes. Without it every sowing dab re-rendered every plant already in
//    the garden (84 plants: 44 ms per dab).
/** Most lean (°) a plant right at a path's edge takes away from it. */
const PATH_LEAN = 60; // was 22, then 40 (owner, 2026-12-11 / 12: "lean more", "more again")
/** How a plant at (x, z) is pushed away from a nearby path: "strength,direction" (strength 0 – 1 in steps of 0.1,
 *  direction in radians, world space), or "" with no path within reach. A string, so the plant re-renders only when
 *  it changes. */
function pathAway(f: { path?: Float32Array }, x: number, z: number): string {
  const a = f.path;
  if (!a) return "";
  const R = 1.2; // reach (m); was 0.6, then 0.9
  let gx = 0, gz = 0, near = 0;
  for (let k = 0; k < 8; k++) {
    const t = (k / 8) * Math.PI * 2, v = sampleField(a, x + Math.cos(t) * R, z + Math.sin(t) * R);
    gx -= Math.cos(t) * v;
    gz -= Math.sin(t) * v;
    near = Math.max(near, v);
  }
  if (near < 0.15 || Math.hypot(gx, gz) < 0.05) return "";
  const w = Math.round(Math.min(1, Math.sqrt(near) * 1.15) * 10) / 10; // strong soon after the edge, not only right at it
  const d = Math.round((Math.atan2(gz, gx) / (Math.PI / 8))) * (Math.PI / 8); // 16 directions
  return `${w},${d.toFixed(3)}`;
}

const GrownView = memo(PlantView);
/** A condition of plant `id`. While Grow plays it is read only when the plant's turn comes (gardenStore calm). */
function useTurn<T>(id: number, read: (s: ReturnType<typeof useGarden.getState>) => T): T {
  const last = useRef<{ v: T } | null>(null);
  return useGarden((s) => {
    if (calm.on && last.current && (id + calm.tick) % calm.every) return last.current.v;
    const v = read(s);
    last.current = { v };
    return v;
  });
}

const GardenPlantView = memo(function GardenPlantView({ p }: { p: GardenPlant }) {
  const gy = useGroundAt(p.x, p.z); // standing on the ground, over a mound too (phase 3)
  const ready = useBuildTurn();
  const kind = useGarden((s) => s.kinds[p.kind]);
  const env = useGarden((s) => s.env);
  const speed = useGarden((s) => s.speed);
  const info = kindInfo(kind, env);
  const driver = useShownDay(p, info.cycle, sproutAge(variedTiming(info.timing, genesOf(p.id))));
  // Once its decline has begun (gardenStore tick), its life ends there whatever the garden does next.
  // Variation (Ecosystem design §6): its own genes, from its id; it flowers a little earlier or later.
  const genes = useMemo(() => genesOf(p.id), [p.id]);
  const timing = useMemo(() => {
    const t = variedTiming(info.timing, genes);
    return p.cut === undefined ? t : { ...t, life: p.cut };
  }, [info.timing, p.cut, genes]);
  // Wind: the sway follows the garden's wind and its direction (world space: animation.ts turns it into the plant's).
  // How strongly this kind responds (plant/response.ts: from its form, plus what the player set in Construct).
  const resp = useMemo(() => responseOf(kind), [kind]);
  // The wind where it stands: global plus the Wind Brush (envField.ts windAt, whole numbers).
  // In steps (wind 10, direction 30°): the sway goes into the plant's materials, so every distinct value is a batch of
  // its own; exact painted wind gave 73 batches for 96 plants (≈1 300 draw calls, 2026-12-10).
  const localWind = useTurn(p.id, (s) => Math.round(windAt(s.env, s.field, p.x, p.z).wind / 10) * 10);
  const localWindDir = useTurn(p.id, (s) => (Math.round(windAt(s.env, s.field, p.x, p.z).windDir / 30) * 30) % 360);
  const here = useMemo(() => ({ ...env, wind: localWind, windDir: localWindDir }), [env, localWind, localWindDir]);
  const windAmt = swayOf(here) * resp.flex;
  const plantAnimation = useMemo(() => ({ ...kind.plantAnimation, wind: windAmt, windDir: here.windDir }), [kind, windAmt, here.windDir]);
  // How the sun, water and wind shape this plant (owner, 2026-12-09, plant/environment.ts).
  // Local sun / water painted where it stands (whole numbers, so a stroke elsewhere doesn't re-render it).
  // Shading (Ecosystem design): taller neighbours' shadows take sun away (gardenStore shadeMap).
  // Topiary: plants in a shape stand close on purpose: no crowding, shading or shared water among them (stressOf)
  const inShape = useGarden((s) => isShrub(s.kinds[p.kind]) && !!topiaryOf(s.topiaries, p.x, p.z));
  const localSun = useTurn(p.id, (s) => Math.round(fieldSunAt(s.field, p.x, p.z) - (inShape ? 0 : (shadeMap(s).get(p.id) ?? 0) * SHADE_SUN)));
  // less where neighbours' roots share it (gardenStore waterTakenMap, Resource Competition)
  // whole numbers: the share taken is a fraction that moves a little every day as neighbours grow, which re-rendered
  // every plant every quarter day (2026-12-11, lag)
  const localWater = useTurn(p.id, (s) => Math.round(waterAt(s.field, p.x, p.z) - (inShape ? 0 : waterTakenMap(s).get(p.id) ?? 0)));
  // Crowding (layer 2): hemmed-in plants grow weak until their neighbours are thinned (gardenStore crowdMap).
  const crowd = useTurn(p.id, (s) => (inShape ? 0 : Math.round((crowdMap(s).get(p.id) ?? 0) * 10) / 10)); // steps of 0.1, as above
  // Nutrients where it stands (whole numbers in steps of 5, so the slow use-up doesn't redraw it every quarter day).
  const nutr = useTurn(p.id, (s) => 50 + Math.round(sampleField(s.field.nutr, p.x, p.z) / 5) * 5);
  // Regular watering: a steady plant blooms nearer its best (gardenStore steady; steps of 0.1)
  const steady = useTurn(p.id, (s) => Math.round((s.steady[p.id] ?? 0) * 10) / 10);
  // Care (care.ts, 2026-12-11): the Sun, Water and Wind it was brushed with, in steps of 0.1
  const careKey = JSON.stringify(careStep(p.care) ?? null);
  const care = useMemo(() => careStep(p.care), [careKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const bloom = Math.min(1, genes.bloom + STEADY_BLOOM * steady + careBloom(care));
  const look = useMemo(() => bloomLook(variedLook(careLook(nutrientLook(crowdLook(lookOf(here, p.rot, { sun: localSun, water: localWater }, resp), crowd), nutr), care, p.rot), genes), bloom), [here, p.rot, localSun, localWater, resp, crowd, nutr, genes, bloom, care]);
  // Survival: stress wilts it (gardenStore stressStep; steps of 0.05 so it redraws now and then, not every tick)
  // below WILT_FROM stress doesn't change the look, so it doesn't redraw the plant either; above it, in steps of 0.1
  // (each step lays the whole plant out again: 2026-12-10, lag)
  const stress = useTurn(p.id, (s) => { const v = s.stress[p.id] ?? 0; return v < WILT_FROM ? 0 : Math.round(v * 10) / 10; });
  // Care quality at Grow (gardenStore careVigor): smaller and sparser with little care, taller and lusher with a lot
  const cv = careVigor(p.cq ?? 0.5);
  // Paths (owner, 2026-12-11): a plant beside a path leans away from it, into its own bed (up to PATH_LEAN°)
  const away = useTurn(p.id, (s) => pathAway(s.field, p.x, p.z));
  // Topiary (2026-12-12, topiary.ts): the shape this plant stands in, if any. Set before it grew, it grows up to the
  // shape's top and branches out more to fill it; either way what sticks out is cut (PlantView clip).
  const topi = useGarden((s) => (isShrub(s.kinds[p.kind]) ? topiaryOf(s.topiaries, p.x, p.z) : undefined));
  const fill = !!topi && !topi.grown.includes(p.id);
  const fillTop = topi ? (spanAt(topi, p.x, p.z)?.[1] ?? 0) : 0;
  // how far it must grow to reach the top: taller (its stem grows longer) or, for a low shape, the whole plant smaller
  // so it fits with its leaves and flowers in proportion (rather than a long stem cut short)
  const size = p.scale * gardenSize(kind); // its size in the garden (gardenStore gardenSize)
  const fitK = fill ? (fillTop * 1.08) / Math.max(0.05, kind.parts.stem.shape.length * cv.size * size) : 1;
  const fitUp = Math.max(1, Math.min(3, fitK)), fitDown = Math.max(0.25, Math.min(1, fitK));
  const clip = useMemo<PlantClip | undefined>(() => {
    if (!topi) return undefined;
    const c = Math.cos(p.rot), sn = Math.sin(p.rot), k = size * fitDown;
    // plant space → world: turned by its rot, scaled, at its foot (the group below)
    return (v, stem) => keeps(topi, p.x + k * (v.x * c + v.z * sn), k * v.y, p.z + k * (-v.x * sn + v.z * c), stem);
  }, [topi, p.x, p.z, p.rot, size, fitDown]);
  const shaped = useMemo(() => {
    const l = stressedLook(prunedLook(look, p.pruned ?? 0), stress, WILT_FROM);
    let lean = l.lean, leanDir = l.leanDir;
    if (away) {
      const [aw, ad] = away.split(",").map(Number); // strength 0 – 1, world direction (radians)
      const a = (l.leanDir * Math.PI) / 180, b = ad + p.rot; // into the plant's own space (environment.ts toLocal)
      const lx = l.lean * Math.cos(a) + aw * PATH_LEAN * Math.cos(b), lz = l.lean * Math.sin(a) + aw * PATH_LEAN * Math.sin(b);
      lean = Math.min(72, Math.hypot(lx, lz)); // layout caps the whole lean at 75°
      leanDir = (Math.atan2(lz, lx) * 180) / Math.PI;
    }
    const out = { ...l, lean, leanDir, height: l.height * cv.size, thick: l.thick * (0.5 + cv.size * 0.5), leaf: l.leaf * (0.6 + cv.size * 0.4), vigor: l.vigor * cv.count, flower: l.flower * cv.flower };
    if (fill) {
      // grow toward the shape's top (a little past it, to be cut flat) and branch out more to fill it; care still
      // scales it (cv above), so a poorly kept plant fills it less
      out.height *= fitUp;
      out.vigor *= 1.8;
      out.leaf *= 1.2;
      out.lean = Math.min(out.lean, 10); // upright, into the shape
    }
    return out;
  }, [look, p.pruned, stress, cv.size, cv.count, cv.flower, away, p.rot, fill, fitUp]);
  // Styling by care (owner, 2026-12-11; gardenStore organStyle): the designed plant is its full potential. Each new
  // organ comes out styled, partly styled or plain by how well the plant was growing when it began to form (its care
  // history); organs already grown keep their look. No look change over the whole plant any more (no fade).
  const parts = useMemo(() => gardenParts(kind.parts), [kind.parts]);
  const plain = useMemo(() => gardenParts(styledParts(kind.parts, 0)), [kind.parts]);
  // read when an organ forms, so a longer care history alone doesn't draw the plant anew
  const pNow = useRef(p);
  pNow.current = p;
  const stemStyled = organStyle(p, 1, timing.germinate) >= 0.5;
  const organ = useMemo<OrganStyle>(
    () => ({ plain, styled: (seed, born) => organStyle(pNow.current, seed, born), stem: stemStyled }),
    [plain, stemStyled],
  );
  const styled = "one"; // one look for good: the fade below never runs
  const spec = useMemo<PlantSpec>(
    () => ({
      ...kind,
      parts,
      plantAnimation,
      look: shaped,
      // speed = seconds for the whole life, so a scattering flower blows away in ~3 s of garden time.
      // the day itself comes from the driver
      growth: { ...kind.growth, on: true, auto: false, timing, day: driver.day, speed: info.cycle / Math.max(0.1, speed), underground: false },
    }),
    [kind, parts, plantAnimation, shaped, timing, info.cycle, speed], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Its own animation clock, from its id: a start somewhere in the first ~minute and a pace of 0.85–1.15×, so
  // neighbours never sway in step.
  const clock = useMemo(() => {
    const h = (k: number) => Math.abs(Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453) % 1;
    return { offset: h(1) * 60, rate: 0.85 + h(2) * 0.3 };
  }, [p.id]);
  // Look change (scene/fade.ts): when the look flips (bloomStyle.ts), the old view stays a moment, frozen on its
  // last day, and the new look coats the plant from the flower down over FADE_S seconds, slow in and slow out.
  // One fade object per look, so each view keeps its own.
  // one fade object per look (per share of Styling), made when first needed
  const fadeMap = useMemo(() => new Map<string, Fade>(), []);
  const fades = useMemo(() => new Proxy({} as Record<string, Fade>, { get: (_, k: string) => { let f = fadeMap.get(k); if (!f) fadeMap.set(k, (f = { value: 0 })); return f; } }), [fadeMap]);
  const was = useRef({ styled, spec });
  const leaving = useRef<{ key: string; spec: PlantSpec; driver: PlantDriver; t0: number } | null>(null);
  if (was.current.styled !== styled) {
    const key = String(was.current.styled);
    leaving.current = { key, spec: was.current.spec, driver: { day: driver.day }, t0: -1 };
    fades[key].value = 0;
    fades[String(styled)].value = encodeFade(0, 1, false); // hidden until the first frame
  }
  was.current = { styled, spec };
  const [, done] = useState(0);
  useFrame((state) => {
    const l = leaving.current;
    if (!l) return;
    if (l.t0 < 0) l.t0 = state.clock.elapsedTime;
    // Let it grow taking keyframes (catchUp): no one watches the coat spread, so it is done at once
    const t = catchUp.on ? 1 : Math.min(1, (state.clock.elapsedTime - l.t0) / FADE_S);
    const k = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
    const comingIn = fades[String(styled)];
    // both measure the front against the same height, so they meet exactly
    const h = Math.max(comingIn.top ?? 0, fades[l.key].top ?? 0, 0.1) * size;
    fades[l.key].value = encodeFade(k, h, true);
    comingIn.value = t >= 1 ? 0 : encodeFade(k, h, false);
    if (t >= 1) { leaving.current = null; fades[l.key].value = 0; done((n) => n + 1); }
  });
  // Select tool (player garden): the brush paints the selection; a picked plant glows the brush's fluorescent green
  // from its foot (owner, 2026-12-09), fading in and out.
  const picked = useGarden((s) => s.selected.includes(p.id));
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, dt) => {
    const m = halo.current;
    if (!m) return;
    const to = picked ? GLOW_OPACITY : 0;
    m.opacity += (to - m.opacity) * Math.min(1, dt * 8);
    m.visible = m.opacity > 0.005;
  });
  // Pointer breeze: the plant leans away from the passing pointer and springs back (see `breeze` below).
  const lean = useRef<THREE.Group>(null);
  const sway = useRef({ ax: 0, az: 0, vx: 0, vz: 0, tw: 0, vtw: 0, windSeen: 0 });
  // Care pulses (care.ts): what the Sun / Water / Wind brush does right away. perk = the plant's size and stretch,
  // glow = a warm (sun) or cool (water) light at its foot.
  const perk = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, dt) => {
    const g = lean.current;
    if (!g) return;
    const st = sway.current;
    const h = Math.min(dt, 0.05);
    const pl = pulses.get(p.id), now = performance.now();
    // Sun: rises toward the light and swells a little (slow in, slow out over 2.4 s); Water: stands up straight and
    // stretches (1.8 s); Wind: a gust that pushes it downwind and turns it about its stem.
    const sunH = hump(pl?.sun, now, 2400), waterH = hump(pl?.water, now, 1800);
    const wind = pl?.wind;
    if (wind && wind.at > st.windSeen) {
      st.windSeen = wind.at;
      const l = Math.hypot(wind.x ?? 0, wind.z ?? 0) || 1;
      st.vx += ((wind.x ?? 0) / l) * 2.6 * wind.k;
      st.vz += ((wind.z ?? 0) / l) * 2.6 * wind.k;
      st.vtw += (Math.random() < 0.5 ? -1 : 1) * 3.2 * wind.k;
    }
    st.vtw += (-st.tw * 30 - st.vtw * 4) * h;
    st.tw += st.vtw * h;
    if (perk.current) {
      const up = 1 + 0.06 * sunH + 0.08 * waterH, wide = 1 + 0.05 * sunH - 0.015 * waterH;
      perk.current.scale.set(wide, up, wide);
    }
    if (glow.current) {
      const o = Math.max(sunH * 0.85, waterH * 0.6);
      glow.current.opacity = o;
      glow.current.visible = o > 0.01;
      if (o > 0.01) glow.current.color.set(sunH >= waterH ? "#ffc94a" : "#6fd3ff");
    }
    const dx = p.x - breeze.x, dz = p.z - breeze.z;
    const d = Math.hypot(dx, dz) || 1e-3;
    const near = breeze.on ? Math.exp(-((d / BREEZE_R) ** 2)) : 0;
    // push away from the pointer, more while it moves, plus along its path
    const push = near * (0.05 + Math.min(1, breeze.gust) * 0.3);
    // the sun pulse leans it toward the sun; the water pulse holds it upright (pulls the target in)
    const sunA = (useGarden.getState().env.sunDir * Math.PI) / 180, stand = 1 - 0.8 * waterH;
    const tx = ((dx / d) * push + breeze.vx * near * 0.06) * stand + Math.cos(sunA) * 0.1 * sunH;
    const tz = ((dz / d) * push + breeze.vz * near * 0.06) * stand + Math.sin(sunA) * 0.1 * sunH;
    // spring toward the target lean (a little bouncy), stiffness varies a bit per plant
    const k = 38 * clock.rate, damp = 5.5;
    st.vx += ((tx - st.ax) * k - st.vx * damp) * h;
    st.vz += ((tz - st.az) * k - st.vz * damp) * h;
    st.ax += st.vx * h;
    st.az += st.vz * h;
    // lean toward +x = turn about z by −angle; toward +z = turn about x by +angle
    g.rotation.set(Math.max(-0.45, Math.min(0.45, st.az)), Math.max(-0.6, Math.min(0.6, st.tw)), -Math.max(-0.45, Math.min(0.45, st.ax)));
  });
  return (
    <group position={[p.x, gy, p.z]} userData={{ kind: p.kind }}>
      <group ref={lean}>
        <group ref={perk}>
        <group
          rotation={[0, p.rot, 0]}
          scale={size * fitDown}
        >
          <PlantClockContext.Provider value={clock}>
            {/* one keyed list, so the view that is leaving keeps its built plant (no remount) */}
            {ready && [
              <FadeContext.Provider key={String(styled)} value={fades[String(styled)]}>
                <GrownView spec={spec} driver={driver} organStyle={organ} clip={clip} />
              </FadeContext.Provider>,
              leaving.current && (
                <FadeContext.Provider key={leaving.current.key} value={fades[leaving.current.key]}>
                  <PlantView spec={leaving.current.spec} driver={leaving.current.driver} />
                </FadeContext.Provider>
              ),
            ]}
          </PlantClockContext.Provider>
        </group>
        </group>
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} renderOrder={9}>
        <circleGeometry args={[0.55 * Math.max(0.6, size), 48]} />
        <meshBasicMaterial ref={glow} map={glowTexture()} transparent opacity={0} visible={false} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} renderOrder={9}>
        <circleGeometry args={[0.42 * Math.max(0.6, size), 48]} />
        <meshBasicMaterial ref={halo} color={GLOW_GREEN} map={glowTexture()} transparent opacity={0} visible={false} depthTest={false} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
});

/**
 * Real-time sun (player garden, owner 2026-12-08): the sun follows the player's local clock. A simple day arc:
 * rises at 6:00 in the east, highest at 12:00, sets at 18:00 in the west; at night the garden really goes dark.
 * Re-read once a minute. `light` 0 (night) – 1 (noon); `sky` 0 (night) – 1 (day) for the background.
 */
export function sunAt(date: Date) {
  const h = date.getHours() + date.getMinutes() / 60;
  const arc = ((h - 6) / 12) * Math.PI; // 0 at sunrise, π at sunset
  const elev = Math.sin(arc); // < 0 at night
  const smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const dir = new THREE.Vector3(Math.cos(arc) * 6, Math.max(0.6, elev * 7), 2.5);
  return { dir, light: smooth(-0.05, 0.5, elev), sky: smooth(-0.15, 0.2, elev), low: 1 - smooth(0.1, 0.6, elev) };
}
export function useRealSun(on: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, [on]);
  return useMemo(() => (on ? sunAt(now) : null), [on, now]);
}
const NIGHT = new THREE.Color("#0a0d18");

// 5. Garden batching (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md C): every plant's petals, leaves, sepals …
//    of one kind are drawn by one InstancedMesh per part and layer (scene/gardenBatch.ts), instead of a few small
//    ones per plant: ~1 300 draw calls for 82 plants became one per kind × part × layer, plus each plant's stem.
const batchBuffer = new THREE.Vector2();
function BatchRunner({ batcher }: { batcher: GardenBatcher }) {
  useFrame((state) => {
    state.gl.getDrawingBufferSize(batchBuffer);
    batcher.update(state.clock.elapsedTime, batchBuffer, state.gl);
  });
  return <primitive object={batcher.group} />;
}

function Plants() {
  // Only the plants standing on the current day (the Time slider can move the day back and forth).
  const plants = useGarden(useShallow((s) => s.plants.filter((p) => isAlive(s, p, s.day))));
  const batcher = useMemo(() => new GardenBatcher(), []);
  return (
    <BatchContext.Provider value={batcher}>
      <BuildQueue />
      <GrowthScheduler />
      {plants.map((p) => (
        <GardenPlantView key={p.id} p={p} />
      ))}
      <Vines />
      <BatchRunner batcher={batcher} />
    </BatchContext.Provider>
  );
}

function Clock() {
  const tick = useGarden((s) => s.tick);
  useFrame((_, dt) => tick(Math.min(dt, 0.1)));
  return null;
}

/** The floor plus the brush: a ring on the floor under the pointer; dragging dabs seeds (or erases) along the way.
 * The floor is invisible except for the shadows on it (ShadowMaterial), so the garden stands on white. */
/** Scene light strength: the old default Sun 65, kept when the Sun slider stopped lighting the scene. */
const SCENE_SUN = 0.65;

/** Draw (Shape tool): one mode on surfaces and in the air (owner, 2026-12-10). A stroke starts on the ground or a
 *  shape; then the pen sits on a see-through sheet facing the camera at the start's depth, unless a surface (a shape,
 *  the ground) is nearer under the pointer, where it follows that surface. So dragging up rises into the air, dragging
 *  over the ground or a shape follows it; in the Top view the sheet lies flat. Shift: surfaces only. Followed on the
 *  window, so the pen keeps going over the sky. */
function DrawPen() {
  const { camera, gl } = useThree();
  useEffect(() => {
    let sheet: THREE.Plane | null = null;
    let meshes: THREE.Mesh[] = [];
    const ray = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ndc = new THREE.Vector2(), p = new THREE.Vector3(), q = new THREE.Vector3(), dir = new THREE.Vector3();
    const unsub = useGarden.subscribe((s, prev) => {
      if (s.drawing && !prev.drawing) {
        const d = s.drawing;
        camera.getWorldDirection(dir);
        sheet = new THREE.Plane().setFromNormalAndCoplanarPoint(dir.clone().negate(), new THREE.Vector3(d[0], d[1], d[2]));
        meshes = propMeshes(s.props);
      } else if (!s.drawing) sheet = null;
    });
    const move = (e: PointerEvent) => {
      const g = useGarden.getState();
      if (!g.drawing || !sheet) return;
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      // nearest surface: a shape, or the bed
      let best = Infinity;
      const hit = ray.intersectObjects(meshes, false)[0];
      if (hit) { best = hit.distance; p.copy(hit.point); }
      if (ray.ray.intersectPlane(ground, q) && Math.abs(q.x) <= GROUND_HALF && Math.abs(q.z) <= GROUND_HALF) {
        const d = q.distanceTo(ray.ray.origin);
        if (d < best) { best = d; p.copy(q); }
      }
      // or the sheet, if it is nearer
      if (!e.shiftKey && ray.ray.intersectPlane(sheet, q)) {
        const d = q.distanceTo(ray.ray.origin);
        if (d < best) { best = d; p.copy(q); }
      }
      if (best < Infinity) g.drawAt(p.x, Math.max(0, p.y), p.z);
    };
    window.addEventListener("pointermove", move);
    return () => { unsub(); window.removeEventListener("pointermove", move); };
  }, [camera, gl]);
  return null;
}

/** The bed (owner, 2026-12-10): a white slab where things can be planted, a little thick, with a soft shadow under
 *  it on the sky, so the player sees where the garden is. Plant shadows still fall on the invisible plane on top. */
const BED_DEPTH = -0.12;
function BedSlab() {
  const H = GROUND_HALF;
  const mats = useMemo(() => {
    // not tone mapped: the top is pure white, as the old white world was
    const side = new THREE.MeshBasicMaterial({ color: "#dfe5ed", toneMapped: false });
    const top = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
    return [side, side, top, side, side, side]; // box faces: +x −x +y −y +z −z
  }, []);
  const shadow = useMemo(() => {
    // a soft-edged rectangle: dark in the middle, fading out over the margin
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d")!;
    x.filter = "blur(10px)";
    x.fillStyle = "rgba(40, 60, 90, 1)";
    x.fillRect(24, 24, 80, 80);
    const t = new THREE.CanvasTexture(c);
    return t;
  }, []);
  useEffect(() => () => { mats[0].dispose(); mats[2].dispose(); shadow.dispose(); }, [mats, shadow]);
  const S = H * 2 * (128 / 80); // the texture's rectangle covers the bed, its blur spreads past the edges
  return (
    <>
      <mesh position={[0, BED_DEPTH / 2 - 0.001, 0]} material={mats} raycast={() => null}>
        <boxGeometry args={[H * 2, -BED_DEPTH, H * 2]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.25, BED_DEPTH + 0.012, 0.35]} raycast={() => null} renderOrder={-1}>
        <planeGeometry args={[S, S]} />
        <meshBasicMaterial map={shadow} transparent opacity={0.35} depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}

/** Mounds made visible (phase 3): shaded white relief, drawn only where the ground is raised. */
function MoundSurface({ geo }: { geo: THREE.BufferGeometry }) {
  const any = useGarden((s) => !!s.field.height && s.field.height.some((v) => v > 0));
  const mats = useMemo(moundMaterials, []);
  useEffect(() => () => { mats.surface.dispose(); mats.depth.dispose(); }, [mats]);
  // closed at the bed's edge: walls the colour of the slab's sides up to the mound (terrain.ts buildSkirt)
  const groundKey = useGroundKey();
  const skirt = useMemo(() => buildSkirt(useGarden.getState().field.height), [groundKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => skirt?.dispose(), [skirt]);
  if (!any) return null;
  return (
    <>
      <mesh geometry={geo} material={mats.surface} customDepthMaterial={mats.depth} castShadow receiveShadow raycast={() => null} />
      {skirt && (
        <mesh geometry={skirt} raycast={() => null}>
          <meshBasicMaterial color="#dfe5ed" side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      )}
    </>
  );
}

function Bed() {
  const brush = useGarden((s) => s.brush);
  const groundGeo = useGroundGeometry();
  // the floor catches shadows on flat ground only: a mound is its own lit, shadowed surface (terrain.ts heightMask)
  const floorMat = useMemo(() => heightMask(new THREE.ShadowMaterial({ transparent: true }), "flat"), []);
  useEffect(() => () => floorMat.dispose(), [floorMat]);
  const sun = SCENE_SUN;
  const cinema = useGarden((s) => s.light.mode === "cinema");
  const ring = useRef<THREE.Mesh>(null);
  const painting = useRef<THREE.Vector3 | null>(null);
  // Area / Rows planting (plantPlan.ts): the outline being drawn, planted on release
  const plan = useRef<{ how: "area" | "rows"; pts: Pt[] } | null>(null);
  const [, redrawPlan] = useState(0);
  // Topiary: the shape being dragged (and where it was grabbed), or the closed outline being drawn
  const topiDrag = useRef<{ id: number; ox: number; oz: number } | null>(null);
  const topiLine = useRef<Pt[] | null>(null);
  // Hold-and-drag row of walls / pillars / frames / arches: where the next piece starts, and how many so far
  const row = useRef<{ x: number; z: number; placed: number } | null>(null);
  // Wall being drawn along the drag (ground points)
  const wallLine = useRef<Pt[] | null>(null);
  useEffect(() => {
    const up = () => {
      painting.current = null;
      topiDrag.current = null;
      // a wall drawn along the drag: one curved wall; a click with hardly any drag: one straight wall as before
      const wl = wallLine.current;
      if (wl) {
        wallLine.current = null;
        redrawPlan((n) => n + 1);
        let len = 0;
        for (let i = 1; i < wl.length; i++) len += Math.hypot(wl[i][0] - wl[i - 1][0], wl[i][1] - wl[i - 1][1]);
        if (len < 0.3) useGarden.getState().addProp(wl[0][0], 0, wl[0][1]);
        else useGarden.getState().addWall(wl);
      }
      // a row that never got going (a click, no drag): one piece where clicked, turned at random as before
      const rw = row.current;
      row.current = null;
      if (rw && rw.placed === 0) useGarden.getState().addProp(rw.x, 0, rw.z);
      const tl = topiLine.current;
      if (tl) {
        topiLine.current = null;
        redrawPlan((n) => n + 1);
        const t = outlineShape(tl, useGarden.getState().brush.topiaryHeight ?? 1);
        if (t) useGarden.getState().addTopiary(t);
      }
      // the Draw stroke ends first, whatever happens below (2026-12-11: an error in the Area / Rows planting after
      // it left every Draw stroke open, so no tube was ever made)
      if (useGarden.getState().drawing) useGarden.getState().endDraw();
      const pl = plan.current;
      if (pl) {
        plan.current = null;
        redrawPlan((n) => n + 1);
        useGarden.getState().plantPoints(planRows(pl));
      }
    };
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);
  const dab = (pt: THREE.Vector3) => {
    const g = useGarden.getState();
    if (g.brush.mode === "sow") g.sow(pt.x, pt.z);
    else if (g.brush.mode === "erase") g.erase(pt.x, pt.z);
    else if (g.brush.mode === "clean") g.sweep(remainsUnder(pt.x, pt.z, g.brush.radius));
    else if (g.brush.mode === "thin") g.thin(pt.x, pt.z);
    else if (g.brush.mode === "select") g.selectAt(pt.x, pt.z);
    else if (g.brush.mode === "sun" || g.brush.mode === "water" || g.brush.mode === "nutr" || g.brush.mode === "irrigate" || g.brush.mode === "path" || g.brush.mode === "grass" || g.brush.mode === "pebble" || g.brush.mode === "mound") g.paintEnv(pt.x, pt.z);
    else if (g.brush.mode === "wind" && (g.brush.sign ?? 1) < 0) g.paintWindAt(pt.x, pt.z, 1, 0); // Calm: no direction needed
    else if (g.brush.mode === "prop" && !g.editing) g.addProp(pt.x, 0, pt.z);
    else if (g.brush.mode === "shape") {
      // Shape brush (prototype): a sphere sitting on the ground, half the brush size
      const r = g.brush.radius * 0.5;
      g.addBlob({ x: pt.x, y: r * 0.6, z: pt.z, r });
    }
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    moveBreeze(e.point.x, e.point.z);
    if (useGarden.getState().drawing) return; // drawing a tube: DrawPen follows the pointer
    const wl = wallLine.current;
    if (wl) {
      const [lx, lz] = wl[wl.length - 1];
      if (Math.hypot(e.point.x - lx, e.point.z - lz) > 0.12) { wl.push([e.point.x, e.point.z]); redrawPlan((n) => n + 1); }
      return;
    }
    const rw = row.current;
    if (rw) {
      const g = useGarden.getState(), how = ROW_BUILD[g.propType];
      if (!how) return;
      const L = how.gap * g.propSize;
      let dx = e.point.x - rw.x, dz = e.point.z - rw.z, d = Math.hypot(dx, dz);
      while (d >= L) {
        dx /= d; dz /= d;
        // a piece's width runs along its own x, which a turn of r points at (cos r, −sin r)
        const along = Math.atan2(-dz, dx);
        if (how.face === "dots") g.addProp(rw.x + dx * L, 0, rw.z + dz * L, along);
        else g.addProp(rw.x + dx * L * 0.5, 0, rw.z + dz * L * 0.5, how.face === "along" ? along : along + Math.PI / 2);
        rw.x += dx * L; rw.z += dz * L; rw.placed++;
        dx = e.point.x - rw.x; dz = e.point.z - rw.z; d = Math.hypot(dx, dz);
      }
      if (ring.current) { ring.current.visible = true; ring.current.position.set(e.point.x, e.point.y + 0.01, e.point.z); }
      return;
    }
    const td = topiDrag.current;
    if (td) { useGarden.getState().updateTopiary(td.id, { x: e.point.x + td.ox, z: e.point.z + td.oz }); return; }
    const tl = topiLine.current;
    if (tl) {
      const [lx, lz] = tl[tl.length - 1];
      if (Math.hypot(e.point.x - lx, e.point.z - lz) > 0.05) { tl.push([e.point.x, e.point.z]); redrawPlan((n) => n + 1); }
      return;
    }
    const pl = plan.current;
    if (pl) {
      const last = pl.pts[pl.pts.length - 1];
      if (pl.how === "rows") { pl.pts = [pl.pts[0], [e.point.x, e.point.z]]; redrawPlan((n) => n + 1); }
      else if (Math.hypot(e.point.x - last[0], e.point.z - last[1]) > 0.06) { pl.pts.push([e.point.x, e.point.z]); redrawPlan((n) => n + 1); }
      return;
    }
    if (ring.current) {
      ring.current.position.set(e.point.x, e.point.y + 0.01, e.point.z);
      // Area / Rows draw an outline instead of dabbing a brush
      ring.current.visible = !(brush.mode === "sow" && (brush.how ?? "brush") !== "brush") && brush.mode !== "topiary";
    }
    const last = painting.current;
    // selecting follows the brush closely; sowing and erasing dab every ~0.6 radius
    if (last && brush.mode === "wind") {
      // the wind follows the stroke: each dab combs toward the way the brush is moving
      if (last.distanceTo(e.point) > Math.max(0.05, brush.radius * 0.15)) {
        useGarden.getState().paintWindAt(e.point.x, e.point.z, e.point.x - last.x, e.point.z - last.z);
        painting.current = e.point.clone();
      }
      return;
    }
    if (last && (brush.mode === "irrigate" || brush.mode === "path")) {
      // a channel or a path is a line: fill in between pointer events so a quick stroke doesn't leave gaps
      const step = brush.mode === "path" ? Math.max(0.05, brush.radius * 0.3) : 0.05, n = Math.floor(last.distanceTo(e.point) / step);
      if (n < 1) return;
      const g = useGarden.getState(), p = new THREE.Vector3();
      for (let i = 1; i <= n; i++) { p.lerpVectors(last, e.point, i / n); g.paintEnv(p.x, p.z); }
      painting.current = e.point.clone();
      return;
    }
    if (last && brush.mode !== "prop" && brush.mode !== "vine" && last.distanceTo(e.point) > brush.radius * (brush.mode === "select" ? 0.15 : brush.mode === "irrigate" ? 0.08 : brush.mode === "sun" || brush.mode === "water" || brush.mode === "nutr" || brush.mode === "grass" || brush.mode === "pebble" || brush.mode === "mound" ? 0.25 : 0.6)) {
      painting.current = e.point.clone();
      dab(e.point);
    }
  };
  // the Plant brush on a shape draws a vine instead (VineView Pointer), and its ring sits on the shape
  useFrame(() => { if (snap.on && ring.current) ring.current.visible = false; });
  const down = (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0 || brush.mode === "look") return;
    if (brush.mode === "sow" && (snap.on || useGarden.getState().editing)) return;
    e.stopPropagation();
    const g0 = useGarden.getState();
    if (brush.mode === "prop" && !g0.editing && isDrawn(g0.propType)) { g0.drawAt(e.point.x, 0, e.point.z); return; }
    // Wall: hold and drag draws one wall that bends along the drag (released: addWall; a click: one straight wall)
    if (brush.mode === "prop" && !g0.editing && g0.propType === "wall") {
      wallLine.current = [[e.point.x, e.point.z]];
      redrawPlan((n) => n + 1);
      return;
    }
    // Pillar, Frame → Grid, Arch: holding builds a row along the drag (props.ts ROW_BUILD)
    const rowType = brush.mode === "prop" && !g0.editing ? ROW_BUILD[g0.propType] : undefined;
    if (rowType) {
      if (rowType.face === "dots") g0.addProp(e.point.x, 0, e.point.z);
      row.current = { x: e.point.x, z: e.point.z, placed: rowType.face === "dots" ? 1 : 0 };
      return;
    }
    if (brush.mode === "sow" && brush.how && brush.how !== "brush") {
      plan.current = { how: brush.how, pts: [[e.point.x, e.point.z]] };
      redrawPlan((n) => n + 1);
      return;
    }
    // Topiary: grab a shape to move it (and pick it); elsewhere place a new one, or start a closed outline
    if (brush.mode === "topiary") {
      const x = e.point.x, z = e.point.z, hit = topiaryAt(g0.topiaries, x, z);
      if (hit) { useGarden.setState({ selTopiary: hit.id }); topiDrag.current = { id: hit.id, ox: hit.x - x, oz: hit.z - z }; return; }
      const kind = brush.topiaryShape ?? "sphere";
      if (kind === "outline") { topiLine.current = [[x, z]]; redrawPlan((n) => n + 1); return; }
      const size = brush.topiarySize ?? 1;
      const id = g0.addTopiary({ kind, x, z, w: size, d: size, h: brush.topiaryHeight ?? 1, rot: 0 });
      topiDrag.current = { id, ox: 0, oz: 0 };
      return;
    }
    // a new selecting stroke starts a new selection; with Shift it adds to the current one
    if (brush.mode === "select" && !e.shiftKey) useGarden.getState().select([]);
    painting.current = e.point.clone();
    dab(e.point);
  };
  // the brush: a fluorescent green glow, strong in the centre and fading out to the radius, no ring stroke (owner,
  // 2026-12-09); erasing keeps a red tint so the two modes stay apart
  const ringColor = brush.mode === "erase" ? "#ff4a3a" : GLOW_GREEN;
  return (
    <>
      <BedSlab />
      <MoundSurface geo={groundGeo} />
      {/* the floor that catches shadows and the pointer: the ground's surface, over mounds too (terrain.ts) */}
      <mesh geometry={groundGeo} receiveShadow onPointerDown={down} onPointerMove={move} onPointerOut={() => { breeze.on = false; if (ring.current) ring.current.visible = false; }}>
        <primitive object={floorMat} attach="material" opacity={(0.08 + 0.17 * sun) * (cinema ? 2.2 : 1)} />
      </mesh>
      {plan.current && <PlanPreview plan={plan.current} />}
      {topiLine.current && <OutlinePreview pts={topiLine.current} n={topiLine.current.length} />}
      {wallLine.current && wallLine.current.length > 1 && <OutlinePreview pts={wallLine.current} n={wallLine.current.length} open />}
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={10}>
        <circleGeometry args={[brush.radius, 64]} />
        <meshBasicMaterial color={ringColor} map={glowTexture()} transparent opacity={brush.mode === "look" ? 0 : GLOW_OPACITY} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
    </>
  );
}


/** The closed outline being drawn with Topiary → Draw. */
function OutlinePreview({ pts, n, open }: { pts: Pt[]; n: number; open?: boolean }) {
  const line = useMemo(() => {
    // on the ground, over mounds too; `open`: the line as drawn (a wall), not closed
    const g = new THREE.BufferGeometry().setFromPoints((open ? pts : [...pts, pts[0]]).map(([x, z]) => new THREE.Vector3(x, groundAt(x, z) + 0.02, z)));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: GLOW_GREEN, depthTest: false, transparent: true, opacity: 0.9 }));
    l.renderOrder = 11;
    return l;
  }, [pts, n]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { line.geometry.dispose(); (line.material as THREE.Material).dispose(); }, [line]);
  return <primitive object={line} />;
}

/** Where an Area / Rows outline puts plants: the seed's own spacing × the chosen Spacing. */
function planRows(pl: { how: "area" | "rows"; pts: Pt[] }): Pt[][] {
  const g = useGarden.getState();
  const gap = spacingOf(g.seed) * (g.brush.space ?? 1.2);
  if (pl.how === "rows") return pl.pts.length < 2 ? [] : rowPoints(pl.pts[0], pl.pts[1], gap, gap);
  return [areaPoints(pl.pts, gap)];
}
/** The outline being drawn (lasso or rectangle) and a dot where each plant will go. */
function PlanPreview({ plan }: { plan: { how: "area" | "rows"; pts: Pt[] } }) {
  const y = 0.02; // just above the ground
  const { line, dots } = useMemo(() => {
    let outline: Pt[] = plan.pts;
    if (plan.how === "rows" && plan.pts.length === 2) {
      const [[ax, az], [bx, bz]] = plan.pts;
      outline = [[ax, az], [bx, az], [bx, bz], [ax, bz]];
    }
    const lg = new THREE.BufferGeometry().setFromPoints([...outline, outline[0]].map(([x, z]) => new THREE.Vector3(x, y, z)));
    const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: GLOW_GREEN, depthTest: false, transparent: true, opacity: 0.9 }));
    line.renderOrder = 11;
    const pts = planRows(plan).flat();
    const dg = new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, y, z)));
    const dots = new THREE.Points(dg, new THREE.PointsMaterial({ color: GLOW_GREEN, size: 9, sizeAttenuation: false, depthTest: false, transparent: true }));
    dots.renderOrder = 11;
    return { line, dots };
  }, [plan, plan.pts, plan.pts.length, plan.pts[plan.pts.length - 1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { line.geometry.dispose(); (line.material as THREE.Material).dispose(); dots.geometry.dispose(); (dots.material as THREE.Material).dispose(); }, [line, dots]);
  return <><primitive object={line} /><primitive object={dots} /></>;
}

const SKY_TOP = "#86b6e4";
const SKY_LOW = "#d9e8f6";
/** The backdrop: a vertical gradient, low colour up to 35 % of the height, then easing to the top colour (PhotoPost's
 *  plain backdrop uses the same curve). */
function skyGradient(low: string, top: string): THREE.Texture {
  const c = document.createElement("canvas");
  c.width = 2; c.height = 256;
  const x = c.getContext("2d")!;
  const lo = new THREE.Color(low), hi = new THREE.Color(top), m = new THREE.Color();
  for (let y = 0; y < 256; y++) {
    const v = 1 - y / 255; // 1 at the top
    const t = Math.min(1, Math.max(0, (v - 0.35) / 0.65));
    m.copy(lo).lerp(hi, t * t * (3 - 2 * t));
    x.fillStyle = `#${m.getHexString()}`;
    x.fillRect(0, y, 2, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** `realSun`: light from the player's real local time, dark at night (player garden). Off = the Digital Garden. */
/** `sky`: a picture behind the garden instead of the blue gradient (the player site's silver haze). */
export default function GardenView({ realSun = false, sky, children }: { realSun?: boolean; sky?: THREE.Texture; children?: ReactNode }) {
  const real = useRealSun(realSun);
  // Scene light × time of day. Not the garden's Sun any more: that one shapes the plants (owner, 2026-12-09).
  const sun = SCENE_SUN * (real ? real.light : 1);
  // The garden's Sun: plant colour saturation (one uniform shared by every garden plant material, batchPatch.ts).
  GARDEN_SAT.value = useGarden((s) => saturationOf(s.env));
  // Sky: blue at the top fading to white toward the horizon (owner, 2026-12-10), so the white bed stands out; at night
  // (real sun) both go dark.
  const dayK = real ? real.sky : 1;
  const bg = `#${NIGHT.clone().lerp(new THREE.Color(sky ? "#e6ebf5" : SKY_LOW), dayK).getHexString()}`;
  const bgTop = `#${NIGHT.clone().lerp(new THREE.Color(sky ? "#aab4c8" : SKY_TOP), dayK).getHexString()}`;
  const skyTex = useMemo(() => skyGradient(bg, bgTop), [bg, bgTop]);
  useEffect(() => () => skyTex.dispose(), [skyTex]);
  // Otherwise the key light (and so the drawn shadows) comes from the garden's Sun direction, the same sun the plants
  // lean toward and the shading is worked out from (owner, 2026-12-10).
  const sunDir = useGarden((s) => s.env.sunDir);
  const sa = (sunDir * Math.PI) / 180;
  const keyPos: [number, number, number] = real ? [real.dir.x, real.dir.y, real.dir.z] : [Math.cos(sa) * 5, 7, Math.sin(sa) * 5];
  const keyColor = real ? `#${new THREE.Color("#fff3e2").lerp(new THREE.Color("#ffb070"), real.low).getHexString()}` : "#fff3e2";
  const night = real ? 1 - real.sky : 0;
  const look = useGarden((s) => s.brush.mode === "look");
  const light = useGarden((s) => s.light);
  const cinema = light.mode === "cinema";
  // The photo finish tone-maps the picture, which would shift self-lit styles (Dream, Glitch, Hydra, drawn looks).
  const photo = useGarden((s) =>
    Object.values(s.kinds).every((k) => Object.values(k.parts).every((p) => p.material.type === "natural" || p.material.type === "pearl")),
  );
  return (
    <Canvas
      camera={{ position: [0, 5.4, 8.2], fov: 42 }} // far enough to see the whole bed (2026-12-10)
      shadows="percentage" // the kind three really draws: with its default every shader made ahead was made again (2026-12-15)
      dpr={[1, 1.5]}
      // No soil to hide them, so seeds and roots below the floor are cut away (renderer-wide clipping plane).
      // (Below the bed's slab, which hides what is just under the surface: BED_DEPTH.)
      onCreated={({ gl }) => (gl.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -(BED_DEPTH + 0.01))])}
    >
      <primitive key={sky ? "sky" : "gradient"} object={sky ?? skyTex} attach="background" />
      {cinema ? (
        <CinemaLights white dark={light.dark} warm={light.warm} sun={sun} extent={GROUND_RADIUS} env={light.env} sunDir={real ? undefined : sunDir} />
      ) : (
        <>
          <SoftEnvironment intensity={ENV_SOFT * (0.5 + 0.5 * sun) * light.env * (1 - 0.85 * night)} />
          <hemisphereLight args={[night > 0.5 ? "#8ea2d8" : "#ffffff", "#e6e6e6", (0.35 + 0.4 * sun) * (1 - 0.8 * night)]} />
          <directionalLight
            position={keyPos}
            color={keyColor}
            intensity={0.2 + 2.2 * sun}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.035} // 0.02 → 0.035 (2026-12-12): sloped mounds showed acne stripes
            shadow-camera-left={-GROUND_RADIUS}
            shadow-camera-right={GROUND_RADIUS}
            shadow-camera-top={GROUND_RADIUS}
            shadow-camera-bottom={-GROUND_RADIUS}
          />
          <directionalLight position={[-3, 2, -4]} color="#ffe6c8" intensity={0.25 * (1 - night) + 0.5 * sun} />
          <directionalLight position={[-4, 1.5, 3]} color="#d6e4ff" intensity={0.3 * (1 - 0.6 * night)} />
        </>
      )}
      <PictureTaker />
      <group userData={{ picture: "hole" }}><Bed /></group>
      <DrawPen />
      <BreezeDecay />
      <group userData={{ picture: "hide" }}><Motes night={night} radius={GROUND_RADIUS} /></group>
      <Plants />
      <Litter />
      <Grass />
      <Pebbles />
      <TopiaryShapes />
      <Shapes />
      <group userData={{ picture: "hide" }}><FieldOverlay /></group>
      <Props />
      <SeedWarmup />
      {children}
      <Clock />
      {cinema && photo && <PhotoPost garden={false} background={bg} backgroundTop={bgTop} vignette={0.35} cinema={light.dark} dof={false} haze={false} keepWhite />}
      <OrbitControls
        makeDefault
        target={[0, 0.3, 0]}
        minDistance={0.4}
        maxDistance={11}
        maxPolarAngle={Math.PI * 0.47}
        enablePan={false}
        // Left drag paints, so orbit sits on the right button (or on the left in Look mode).
        mouseButtons={{ LEFT: look ? THREE.MOUSE.ROTATE : (-1 as THREE.MOUSE), MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      />
    </Canvas>
  );
}
