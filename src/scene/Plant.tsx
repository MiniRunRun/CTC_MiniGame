// The 3D plant: reads the flower settings from the store and turns them into meshes.
//   layoutPlant()  → where flowers, buds and leaves go (+ the stem tubes)
//   assemble()     → one transform per copy of each part
//   PART_MESHES    → the registry (parts.ts): every mesh runs the same pipeline in <PartMesh>
//   <Instances>    → draws all copies of a mesh in one InstancedMesh (one draw call)
// Each geometry is rebuilt only when its own settings change; materials only when theirs do.
import { createContext, memo, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { tintRGB } from "./tint";
import { usePlant } from "../state/store";
import { clipLayout, disposeLayout, layoutPlant, type PlantLayout, type StemTube } from "../plant/layout";
import { assemble, type AnchoredList, type Assembly } from "../plant/assemble";
import { buildPart, ensureAlong } from "../plant/build";
import { WIND_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { useRenderStyle, withRender } from "./renderStyle";
import { buildPartMaterials, tickMaterials, type PartMaterials } from "./partMaterial";
import type { PlantMotion } from "./animation";
import { PART_MESHES, flowerFused, type PartMeshDef } from "./parts";
import { applyPieceInstancing } from "./pieceInstances";
import { applyGardenSat } from "./batchPatch";
import { applyFade, FadeContext } from "./fade";
import { vineLayout } from "../plant/vineLayout";
import { applyStemRings, disposeStemRings, makeStemRings, releaseTemplate, retainTemplate, templateFor, tubeBounds, tubesKey, writeStemRings } from "./stemRings";
import { BatchContext, type BatchSlice } from "./gardenBatch";
import { applyFusedRig, disposeFusedRig, makeFusedRig, updateFusedRig } from "./fusedRig";
import { setWither } from "./wither";
import { setDissolve } from "./dissolve";
import { setBloomHabit } from "./bloom";
import { PERF } from "./perfFlags";
import { budSpecOf, withBudOpening } from "../plant/budForm";
import { applyCenterGrowAll, applyTipLook } from "./centerGrow";
import { habitOf, type FlowerHabit } from "../plant/habit";
import { leafPoseOf, type LeafPose } from "../plant/leafPose";
import { leafMaxHalf } from "../plant/leaf";
import { setLeafPose } from "./leafPose";
import { setBladeForm } from "./bladeForm";
import { formsLeaf, leafForm, petalForm, sepalForm, widthProfile } from "../plant/bladeForm";
import type { ClassId } from "../plant/taxonomy";
import { setLeafDamage } from "./leafDecay";
import { makeGrower, timingOf } from "../plant/growth";
import { decimateTo, triangles } from "../plant/decimate";

/**
 * Part picking (player flower editor, src/play/): when a provider is present, hovering a part makes it glow and a
 * click selects it. Without a provider (builder, Lab, garden) nothing listens, so nothing is ray-cast.
 */
export interface PartPick {
  hover: PartName | null;
  selected: PartName | null;
  onHover: (part: PartName | null) => void;
  onPick: (part: PartName) => void;
}
export const PartPickContext = createContext<PartPick | null>(null);

/** This plant's own animation clock: its time = shared time × rate + offset. A garden full of plants on one clock
 *  sways in perfect step, which looks wrong (owner, 2026-12-09), so each garden plant gets its own (GardenView). */
export const PlantClockContext = createContext<{ offset: number; rate: number }>({ offset: 0, rate: 1 });

/**
 * Growth without re-rendering (owner, 2026-12-09: "让整棵花的生长更新变便宜"). In the garden a plant grows a little
 * almost every frame. Going through React for that re-rendered every part of the plant (~2 ms a plant, most of it
 * React itself), so only ~4 plants could grow per frame. Now the garden hands PlantView a driver: `apply(day)` lays
 * the plant out for that day and gives the new layout to each part, which writes it straight into what it draws
 * (its batch slices, its stem mesh, a few uniforms). A part that can't (a copy count or geometry shape changed, the
 * fused-flower rig, …) answers false and the plant re-renders through React as before.
 */
export interface PlantDriver {
  day: number;
  /** Set by PlantView while it is mounted. */
  apply?: (day: number) => void;
}
type FastUpdate = (layout: PlantLayout, assembly: Assembly) => boolean;
const FastContext = createContext<Set<{ current: FastUpdate }> | null>(null);

/** Free GPU memory for geometries/materials we no longer show. */
function useDisposeOnChange(items: { dispose: () => void }[]) {
  useEffect(() => () => items.forEach((x) => x.dispose()), [items]);
}

const tintColor = new THREE.Color();

/** Per-copy data of one list (assemble.ts), as Instances and the batches take it. */
interface CopyData { matrices: THREE.Matrix4[]; anchors: THREE.Vector3[]; wither: number[]; unfold: number[]; bloom: number[]; tint: number[]; gone: number[] }
type CopyUpdate = (d: CopyData) => boolean;

/** Writes the copies' matrices and states into an InstancedMesh (its count must already match). */
function writeCopies(mesh: THREE.InstancedMesh, geometry: THREE.BufferGeometry, { matrices, anchors, wither, unfold, bloom, tint, gone }: CopyData) {
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.instanceMatrix.needsUpdate = true;
  // Per-copy anchor attribute (each geometry is drawn with one list of copies, so it can live on the geometry).
  const a = new Float32Array(anchors.length * 3);
  anchors.forEach((p, i) => p.toArray(a, i * 3));
  geometry.setAttribute("anchor", new THREE.InstancedBufferAttribute(a, 3));
  geometry.setAttribute("aWither", new THREE.InstancedBufferAttribute(Float32Array.from(wither), 1));
  geometry.setAttribute("aUnfold", new THREE.InstancedBufferAttribute(Float32Array.from(unfold), 1));
  geometry.setAttribute("aBloom", new THREE.InstancedBufferAttribute(Float32Array.from(bloom), 1));
  geometry.setAttribute("aGone", new THREE.InstancedBufferAttribute(Float32Array.from(gone), 1));
  // Per-copy variation: a slight brightness / warmth shift (multiplies the part's color; white = unchanged).
  // Only while there is a free vertex slot (WebGL has 16; the matrix takes 4): a part with many attributes of its own
  // (Pieces with along / across / organ …) goes without, or its program fails to link ("Too many attributes",
  // 2026-12-11, seen once Sun care tinted plants that had no tint before).
  const slots = Object.keys(geometry.attributes).length + 4 + (geometry.getAttribute("aPiece") ? 0 : 1);
  if ((tint.some((v) => v !== 0) || mesh.instanceColor) && (mesh.instanceColor || slots < 16)) {
    tint.forEach((v, i) => mesh.setColorAt(i, tintRGB(v, tintColor)));
    mesh.instanceColor!.needsUpdate = true;
  }
}

/** Draws `geometry` once per matrix, as a single InstancedMesh. */
function Instances({ geometry, material, matrices, anchors, wither, unfold, bloom, tint, gone, castShadow = true, renderOrder = 0, updates }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  anchors: THREE.Vector3[]; // attach point on the stem per copy (for animation, see animation.ts)
  wither: number[]; // Growing State: how dry each copy is (wither.ts)
  unfold: number[]; // Growing State: how open each young leaf is (unfold.ts)
  bloom: number[]; // Growing State: how open each petal is (bloom.ts)
  tint: number[]; // Growing State: per-copy brightness shift (three's instance color)
  gone: number[]; // Scatter death: seed + how dissolved each blown petal is (dissolve.ts)
  castShadow?: boolean;
  renderOrder?: number; // higher = drawn later (used for the see-through halo shell)
  /** The part's copy writers, so it can update them without a re-render (PlantDriver). */
  updates?: Set<{ current: CopyUpdate }>;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    writeCopies(mesh, geometry, { matrices, anchors, wither, unfold, bloom, tint, gone });
    // geometry/material are constructor args: changing them makes a new mesh that needs its matrices again.
  }, [matrices, anchors, wither, unfold, bloom, tint, gone, geometry, material]);
  // without a re-render: only while the copy count stays (it is fixed when the mesh is made)
  const update = useRef<CopyUpdate>(() => false);
  update.current = (d) => {
    const mesh = ref.current;
    if (d.matrices.length !== matrices.length) return false;
    if (mesh) writeCopies(mesh, geometry, d);
    return true;
  };
  useLayoutEffect(() => {
    if (!updates) return;
    updates.add(update);
    return () => { updates.delete(update); };
  }, [updates]);
  if (matrices.length === 0) return null;
  return (
    <instancedMesh
      // Instance count is fixed at creation, so remount when it changes.
      key={matrices.length}
      ref={ref}
      args={[geometry, material, matrices.length]}
      castShadow={castShadow}
      customDepthMaterial={material.userData.dsDepth} // dissolving parts cast dissolving shadows (dissolve.ts)
      renderOrder={renderOrder}
      frustumCulled={false} // copies are spread out; skip the single bounding-box cull
    />
  );
}

/**
 * Garden batching (scene/gardenBatch.ts): instead of drawing its own InstancedMesh, the part hands its copies to
 * the garden, which draws every plant's copies of the same geometry and material at once. Renders only a marker
 * group, whose world matrix tells the garden where this plant is.
 */
function BatchedInstances({ geometry, material, matrices, anchors, wither, unfold, bloom, tint, gone, castShadow = true, renderOrder = 0, clock, dissolve, wind, slices, lod }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  anchors: THREE.Vector3[];
  wither: number[];
  unfold: number[];
  bloom: number[];
  tint: number[];
  gone: number[];
  castShadow?: boolean;
  renderOrder?: number;
  clock: { rate: number; offset: number };
  dissolve: number;
  /** The plant's own wind (amount, world direction x, z): per plant in the batch, so materials stay shared. */
  wind?: [number, number, number];
  /** The part's slices, so it can update them without a re-render (PlantDriver). */
  slices?: Set<BatchSlice>;
  /** Coarser copies of the geometry for farther away, and the part's size (gardenBatch.ts level of detail). */
  lod?: { levels: THREE.BufferGeometry[]; size: number };
  updates?: unknown;
}) {
  const batcher = useContext(BatchContext)!;
  const fade = useContext(FadeContext);
  const marker = useRef<THREE.Group>(null);
  const slice = useRef<BatchSlice | null>(null);
  const base = (geometry.userData.sharedFrom as THREE.BufferGeometry | undefined) ?? geometry;
  useLayoutEffect(() => {
    const s: BatchSlice = (slice.current ??= { base, material, castShadow, renderOrder, marker: marker.current!, matrices, anchors, wither, unfold, bloom, tint, gone, clock, dissolve, fade, wind });
    Object.assign(s, { base, material, castShadow, renderOrder, marker: marker.current!, matrices, anchors, wither, unfold, bloom, tint, gone, levels: lod?.levels, lodSize: lod?.size ?? 0 });
    batcher.set(s);
    slices?.add(s);
  }, [batcher, base, material, castShadow, renderOrder, matrices, anchors, wither, unfold, bloom, tint, gone, lod]); // eslint-disable-line react-hooks/exhaustive-deps
  // clock and dissolve are read every frame, so changing them needs no rewrite of the copies
  useLayoutEffect(() => {
    if (!slice.current) return;
    slice.current.clock = clock;
    slice.current.dissolve = dissolve;
    slice.current.wind = wind;
  }, [clock, dissolve, wind]);
  useEffect(() => () => { if (slice.current) { batcher.remove(slice.current); slices?.delete(slice.current); } }, [batcher, slices]);
  return <group ref={marker} />;
}

/** A part drawn as instances, plus its Mix layer (material B, mix.ts) and its dream halo shell (a see-through enlarged copy) when it has one. */
function Part({ geometry, mats, matrices, anchors, wither, unfold, bloom, tint, gone, batch, updates }: {
  geometry: THREE.BufferGeometry;
  mats: PartMaterials;
  matrices: THREE.Matrix4[];
  anchors: THREE.Vector3[];
  wither: number[];
  unfold: number[];
  bloom: number[];
  tint: number[];
  gone: number[];
  /** In the garden: hand the copies to the garden batches, with this plant's clock and dissolve. */
  batch?: { clock: { rate: number; offset: number }; dissolve: number; wind?: [number, number, number]; slices: Set<BatchSlice>; lod?: { levels: THREE.BufferGeometry[]; size: number }; shadow?: boolean };
  updates?: Set<{ current: CopyUpdate }>;
}) {
  const w = { anchors, wither, unfold, bloom, tint, gone, updates };
  if (batch)
    return (
      <>
        <BatchedInstances geometry={geometry} material={mats.material} matrices={matrices} {...w} {...batch} castShadow={batch.shadow ?? true} />
        {mats.mix && <BatchedInstances geometry={geometry} material={mats.mix} matrices={matrices} {...w} {...batch} castShadow={false} renderOrder={1} />}
        {mats.halo && <BatchedInstances geometry={geometry} material={mats.halo} matrices={matrices} {...w} {...batch} castShadow={false} renderOrder={2} />}
      </>
    );
  return (
    <>
      <Instances geometry={geometry} material={mats.material} matrices={matrices} {...w} />
      {mats.mix && <Instances geometry={geometry} material={mats.mix} matrices={matrices} {...w} castShadow={false} renderOrder={1} />}
      {mats.halo && <Instances geometry={geometry} material={mats.halo} matrices={matrices} {...w} castShadow={false} renderOrder={2} />}
    </>
  );
}

const bufferSize = new THREE.Vector2();
/** Fused grid size for the stem and roots while they grow (they are re-melted every frame). */
const GROWING_DETAIL = 40;
/** Blade mesh detail for plants farther from the camera (garden level of detail, gardenBatch.ts LOD_STEPS): mid
 *  (the form still on), low (flat) and far (a few rows). The garden's own blade detail is already 0.5
 *  (gardenParts.ts), so mid at 0.45 kept ~75 % of the triangles and most garden blades sit at mid: 0.3 keeps ~40 %
 *  (perf audit 2026-12-12; a heart leaf 768 → 580 → ~230 triangles). */
const LOD_DETAIL = [0.3, 0.22, 0.12];
/** Other parts: share of the triangles the mid, low and far copies keep (plant/decimate.ts), and the mesh size
 *  below which a part isn't worth it. */
const LOD_KEEP = [0.35, 0.08, 0.03];
const LOD_MIN_TRIS = 600;

// Shared part geometry (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md B: "instances that reference the geometry").
// A part's geometry depends only on its settings (def.inputs + Build), not on the plant: plants of one kind built
// the same petals / leaves / centers once each. Now the vertex buffers are built once per settings and shared;
// three.js keeps one GPU buffer per BufferAttribute, so every plant that references them draws from the same memory.
// Each plant gets a thin wrapper geometry over the shared attributes, because Instances puts its per-copy data
// (anchor, aWither, …) on the geometry. Parts that follow the plant's own layout (stem, roots) aren't shared.
interface SharedGeos { key: unknown[]; pieces: { geometry: THREE.BufferGeometry; color: string }[]; refs: number }
const SHARED = new Map<string, SharedGeos[]>();
/** Parts too small in the garden to be worth a shadow (perfFlags lightShadows). */
const SMALL_PARTS = new Set(["receptacle", "center", "bud", "fruit", "husk", "seed", "cotyledon"]);
const sameKey = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));
function sharedGeos(id: string, key: unknown[], build: () => { geometry: THREE.BufferGeometry; color: string }[]): SharedGeos {
  const list = SHARED.get(id) ?? [];
  SHARED.set(id, list);
  let e = list.find((x) => sameKey(x.key, key));
  if (!e) {
    e = { key, pieces: build(), refs: 0 };
    list.push(e);
    const made = e;
    setTimeout(() => { if (made.refs === 0) dropShared(id, made); }, 5000); // built but never shown
  }
  return e;
}
function dropShared(id: string, e: SharedGeos) {
  const list = SHARED.get(id);
  const i = list?.indexOf(e) ?? -1;
  if (i < 0) return;
  list!.splice(i, 1);
  const level = id.includes(":lod");
  e.pieces.forEach((p) => { if (!(level && BORROWED.has(p.geometry))) p.geometry.dispose(); });
}
/** Light pieces a level of detail reuses as they are: freed with their own entry, not the level's. */
const BORROWED = new WeakSet<THREE.BufferGeometry>();
const borrow = (g: THREE.BufferGeometry) => { BORROWED.add(g); return g; };
/** A plant's own geometry over shared vertex buffers. */
function wrapGeometry(base: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(base.attributes)) g.setAttribute(name, attr);
  if (base.index) g.setIndex(base.index);
  for (const gr of base.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  if (!base.boundingSphere) base.computeBoundingSphere();
  g.boundingSphere = base.boundingSphere!.clone();
  if (base.boundingBox) g.boundingBox = base.boundingBox.clone();
  g.userData = { ...base.userData, sharedFrom: base };
  return g;
}
/** Frees only the plant's own per-copy buffers of a wrapper, never the shared ones. The shared attributes are taken
 *  off just for the dispose and put back, so a wrapper that is still drawn (React may run a cleanup and the effect
 *  again, StrictMode) keeps working: three.js uploads its own buffers again on the next draw. */
function disposeWrapper(g: THREE.BufferGeometry) {
  const base = g.userData.sharedFrom as THREE.BufferGeometry;
  const kept: [string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute][] = [];
  for (const name of Object.keys(base.attributes))
    if (g.attributes[name] === base.attributes[name]) { kept.push([name, g.attributes[name]]); g.deleteAttribute(name); }
  const index = g.index;
  g.setIndex(null);
  g.dispose();
  for (const [name, attr] of kept) g.setAttribute(name, attr);
  g.setIndex(index);
}

// Shared part materials (garden batching, gardenBatch.ts): plants of a kind draw their copies in one batch, which
// needs one material. Kept per settings with a ref count, like the shared geometry.
interface SharedMats { key: unknown[]; mats: PartMaterials[]; refs: number }
const SHARED_MATS = new Map<string, SharedMats[]>();
function sharedMats(id: string, key: unknown[], build: () => PartMaterials[]): SharedMats {
  const list = SHARED_MATS.get(id) ?? [];
  SHARED_MATS.set(id, list);
  let e = list.find((x) => sameKey(x.key, key));
  if (!e) {
    e = { key, mats: build(), refs: 0 };
    list.push(e);
    const made = e;
    setTimeout(() => { if (made.refs === 0) dropMats(id, made); }, 5000);
  }
  return e;
}
function dropMats(id: string, e: SharedMats) {
  const list = SHARED_MATS.get(id);
  const i = list?.indexOf(e) ?? -1;
  if (i < 0) return;
  list!.splice(i, 1);
  e.mats.forEach((m) => m.disposables.forEach((d) => d.dispose()));
}

/** What the materials of live geometry (stem, roots) depend on: how many, vertex colors, instanced pieces. */
function liveKey(geos: { geometry: THREE.BufferGeometry }[]) {
  return `live:${geos.length}:${geos.map((g) => `${g.geometry.hasAttribute("color")}${!!g.geometry.userData.pieceInstanced}`).join()}`;
}

/** One registry entry: source geometry → build → materials → instances. */
function PartMesh({ def, spec, layout, assembly, plant, habit, leafPose, classId }: {
  def: PartMeshDef;
  spec: PlantSpec;
  layout: PlantLayout;
  assembly: Assembly;
  plant: PlantMotion;
  habit: FlowerHabit;
  leafPose: LeafPose;
  classId: ClassId;
}) {
  const ps = spec.parts[def.part];
  // Cubes used to need finer faces when each piece shows its own gradient (Color by Piece); that gradient is now
  // worked out per pixel (partColor.ts), so plain cubes are enough.
  const fine = false;
  // Parts drawn once per plant (stem, roots) built as Pieces: one shared primitive drawn per piece (pieceInstances.ts).
  // Not while parts can be picked (Builder): picking hits the mesh's triangles, which an instanced piece doesn't have.
  const pickable = useContext(PartPickContext) !== null;
  const instanced = !def.place(spec).list && !pickable;

  // Geometries. Form → Build = Pieces / Fused rebuilds each one (plant/build.ts); every geometry also gets
  // "aAlong" (base → tip) for Material → Color. `own` = ours to free later. `live` = made from the layout's stem /
  // roots, which change every growing frame (also when rebuilt as Pieces / Fused).
  const inputs = def.inputs(spec, layout);
  // Shared between plants unless the part follows this plant's own layout (stem, roots).
  const shareable = !inputs.some((x) => x === layout || (x !== null && x === layout.rootGeometry));
  const build = (L: PlantLayout = layout) => {
    const src = def.source(spec, L);
    const live = !!src.borrowed;
    return src.pieces.map(({ geometry, color }) => {
      if (src.built || ps.build.mode === "smooth") return { geometry: ensureAlong(geometry, def.axis), color, own: !src.borrowed, live };
      // A growing stem / roots are melted again every frame: keep that quick with a coarser grid.
      const build = live && L.growing && ps.build.mode === "fused" ? { ...ps.build, detail: Math.min(ps.build.detail, GROWING_DETAIL) } : ps.build;
      const out = buildPart(geometry, { spec: build, color, axis: def.axis, fine, instanced });
      if (!src.borrowed) geometry.dispose();
      return { geometry: ensureAlong(out, def.axis), color, own: true, live };
    });
  };
  const shared = useMemo(
    () => (shareable ? sharedGeos(def.id, [...inputs, ps.build, fine], () => build().map(({ geometry, color }) => ({ geometry, color }))) : null),
    [shareable, ...inputs, ps.build, fine], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Garden level of detail: blades (petals, leaves, sepals) also built coarse, drawn for plants far from the camera
  // (gardenBatch.ts picks per plant; the natural form has faded out by then, bladeForm.ts).
  const batcherCtx = useContext(BatchContext);
  // Other copied parts (centers, buds, fruits, husks, seeds …) get vertex-clustered copies of their shared mesh
  // (plant/decimate.ts) when it is heavy enough to matter.
  const placed = def.place(spec);
  const bladeLod = (def.id === "petal" || def.id === "leaf" || def.id === "sepal") && placed.kind === "blade";
  const lodable = !!batcherCtx && !!shared && !!placed.list && (bladeLod || shared.pieces.some((p) => triangles(p.geometry) > LOD_MIN_TRIS));
  const sharedLow = useMemo(() => {
    if (!lodable) return null;
    return LOD_DETAIL.map((d, i) => sharedGeos(`${def.id}:lod${i}`, [...inputs, ps.build, fine], () => {
      if (!bladeLod) return shared!.pieces.map(({ geometry, color }) => ({ geometry: triangles(geometry) > LOD_MIN_TRIS ? decimateTo(geometry, LOD_KEEP[i]) : borrow(geometry), color }));
      const at = { ...spec, parts: { ...spec.parts, [def.part]: { ...ps, shape: { ...ps.shape, detail: d } } } } as PlantSpec;
      return def.source(at, layout).pieces.map(({ geometry, color }) => ({ geometry: ensureAlong(geometry, def.axis), color }));
    }));
  }, [lodable, ...inputs, ps.build, fine]); // eslint-disable-line react-hooks/exhaustive-deps
  const lodSize = def.place(spec).size;
  const lods = useMemo(() => sharedLow?.[0].pieces.map((_, i) => ({ levels: sharedLow.map((e) => e.pieces[i].geometry), size: lodSize })), [sharedLow, lodSize]);
  useEffect(() => {
    if (!sharedLow) return;
    sharedLow.forEach((e) => e.refs++);
    return () => {
      sharedLow.forEach((e, i) => {
        e.refs--;
        setTimeout(() => { if (e.refs === 0) dropShared(`${def.id}:lod${i}`, e); }, 1000);
      });
    };
  }, [sharedLow, def.id]);
  useEffect(() => {
    if (!shared) return;
    shared.refs++;
    return () => {
      shared.refs--;
      // let a remount (or a plant of the same kind mounting right after) pick it up before freeing it
      setTimeout(() => { if (shared.refs === 0) dropShared(def.id, shared); }, 1000);
    };
  }, [shared, def.id]);
  // Stem drawn in the shader (garden, Smooth stems; scene/stemRings.ts): a shared template, the rings in a texture.
  const ringStem = useContext(FastContext) !== null && def.id === "stem" && ps.build.mode === "smooth";
  const ringKey = ringStem ? tubesKey(layout.stemTubes) : "";
  const tpl = useMemo(() => (ringStem ? templateFor(layout.stemTubes) : null), [ringStem, ringKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!tpl) return;
    retainTemplate(tpl);
    return () => releaseTemplate(tpl);
  }, [tpl]);
  const rings = useMemo(() => (ringStem ? makeStemRings() : null), [ringStem]);
  useEffect(() => () => { if (rings) disposeStemRings(rings); }, [rings]);
  useLayoutEffect(() => { if (rings) writeStemRings(rings, layout.stemTubes); }, [rings, layout]);
  const stemColor = spec.parts.stem.shape.color;
  const ringGeos = useMemo(() => (tpl ? [{ geometry: tpl.geometry, color: stemColor, own: false, live: true }] : null), [tpl, stemColor]);
  const geos = useMemo(
    () => ringGeos ?? (shared ? shared.pieces.map(({ geometry, color }) => ({ geometry: wrapGeometry(geometry), color, own: true, live: false, wrapped: true })) : build()),
    [ringGeos, shared, ...(shared ? [] : [...inputs, ps.build, fine, instanced])], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => () => geos.forEach((g) => { if (g.geometry.userData.sharedFrom) disposeWrapper(g.geometry); else if (g.own) g.geometry.dispose(); }), [geos]);

  // Growing State: every part can dissolve (scatter death, dissolve.ts).
  const growing = spec.growth.on;
  // Materials (natural / pearl / dream / glitch + Color + Animation), see partMaterial.ts.
  const { list, kind, size, animSize } = def.place(spec);
  // Fused whole flower while growing: one melted shape per head, skinned to its petals (fusedRig.ts).
  const rigged = growing && def.id === "petal" && list === "heads";
  const rig = useMemo(() => (rigged ? makeFusedRig() : null), [rigged]);
  useEffect(() => () => { if (rig) disposeFusedRig(rig); }, [rig]);
  useLayoutEffect(() => { if (rig) updateFusedRig(rig, assembly.fused, assembly.heads.length); }, [rig, assembly]);
  const a = ps.animation;
  // A mesh sitting on the stem already moves with it; don't sway/glitch it a second time.
  const anim = useMemo(() => (def.onStem && (a.type === "sway" || a.type === "glitch") ? { ...a, type: "none" as const } : a), [def.onStem, a]);
  // Leaf pose: the shader needs the leaf's length and widest half (margins roll / ripple against it).
  const poseHalf = def.pose ? leafMaxHalf(spec.parts.leaves.shape) : 0;
  // Natural form: petals open with their bloom, leaves with their unfolding, sepals as they are (bladeForm.ts).
  const formOpen: 0 | 1 | 2 | undefined = def.id === "petal" && list === "petals" ? 1 : def.id === "leaf" ? 2 : def.id === "sepal" ? 0 : undefined;
  const geosKey = useMemo(() => (geos.length > 0 && geos.every((g) => g.live) ? liveKey(geos) : geos), [geos]);
  // Garden batching: parts drawn as copies (list), shared geometry, not the fused-flower rig.
  const batcher = useContext(BatchContext);
  const fade = useContext(FadeContext);
  const batched = !!batcher && !!shared && !!list && !rigged;
  // Shared materials are keyed by what goes into them; the plant's own wind doesn't (in a batch it travels per plant,
  // batchPatch.ts), only whether there is any (it switches the shader's wind code), so plants of a kind share them.
  const share = batched && PERF.shareMaterials;
  const plantKey = useMemo(() => JSON.stringify(share ? { ...plant, whole: { ...plant.whole, wind: (plant.whole.wind ?? WIND_DEFAULT.wind) > 0 ? 1 : 0, windDir: 0 } } : plant), [plant, share]);
  const windRow = useMemo<[number, number, number]>(() => {
    const w = plant.whole.wind ?? WIND_DEFAULT.wind, d = THREE.MathUtils.degToRad(plant.whole.windDir ?? WIND_DEFAULT.windDir);
    return [w, Math.cos(d), Math.sin(d)];
  }, [plant.whole.wind, plant.whole.windDir]);
  const buildMats = (pieces: { geometry: THREE.BufferGeometry; color: string }[]) =>
      pieces.map(({ geometry, color }) => {
        // Pieces, blades and buds carry their colors in the geometry; the rest use one color.
        const vertexColors = geometry.hasAttribute("color");
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const bounds = geometry.userData.stemRings ? tubeBounds(layout.stemTubes) : geometry.boundingSphere!;
        const pm = buildPartMaterials(
          ps.material,
          { vertexColors, color: vertexColors ? undefined : color, doubleSide: def.doubleSide, petal: def.id === "petal" && list === "petals", roughness: def.roughness, paint: ps.color, size, bounds, across: geometry.hasAttribute("aAcross"), haloGeometry: def.halo ? geometry : undefined, lite: !!batcher },
          { spec: anim, part: def.part, kind, size: animSize ?? size, plant, follow: def.follow },
          ps.mix,
          def.unfold ? size : undefined,
          def.bloom && list === "petals" ? size : undefined,
          growing,
          def.pose ? { length: size, half: poseHalf, across: geometry.hasAttribute("aAcross") } : undefined,
          formOpen !== undefined && geometry.hasAttribute("aAcross") ? { length: size, open: formOpen } : undefined,
        );
        if (geometry.userData.pieceInstanced) applyPieceInstancing([pm.material, pm.mix, pm.halo]);
        // the flower center grows with the flower, each filament swaying on its own (centerGrow.ts)
        if (geometry.hasAttribute("aRoot")) applyCenterGrowAll(pm, geometry.hasAttribute("aTip"));
        if (geometry.userData.tipLook) for (const m of [pm.material, pm.mix]) if (m) applyTipLook(m, geometry.userData.tipLook);
        if (geometry.userData.stemRings && rings) applyStemRings(pm, rings);
        if (batcher) for (const m of [pm.material, pm.mix]) if (m) applyGardenSat(m); // the garden's Sun: saturation
        // the plant's look cross-fade (fade.ts): meshes it draws itself (batched copies read it from the batch)
        if (batcher && fade && !batched) for (const m of [pm.material, pm.mix, pm.halo, pm.material.userData.dsDepth as THREE.Material | undefined]) if (m) applyFade(m, fade);
        if (rig && geometry.hasAttribute("aOrgan"))
          for (const m of [pm.material, pm.mix, pm.halo]) {
            if (!m) continue;
            applyFusedRig(m, rig);
            if (m.userData.dsDepth) applyFusedRig(m.userData.dsDepth, rig); // the shadow follows the petals too
          }
        return pm;
      });
  const sharedM = useMemo(
    () => (batched ? sharedMats(def.id, [shared, ps.material, ps.color, ps.mix, a, def.onStem, kind, size, animSize, plantKey, list, growing, poseHalf], () => buildMats(shared!.pieces)) : null),
    [batched, shared, ps.material, ps.color, ps.mix, a, def, kind, size, animSize, plantKey, list, growing, poseHalf], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    if (!sharedM) return;
    sharedM.refs++;
    return () => {
      sharedM.refs--;
      setTimeout(() => { if (sharedM.refs === 0) dropMats(def.id, sharedM); }, 1000);
    };
  }, [sharedM, def.id]);
  const ownMats = useMemo(
    () => (sharedM ? null : buildMats(geos)),
    // Live geometry (stem, roots; smooth or rebuilt) changes every growing frame; its materials don't depend on it, so keep them.
    [sharedM, geosKey, rings, ps.material, ps.color, ps.mix, anim, kind, size, animSize, plant, def, list, growing, rig, poseHalf], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const mats = sharedM ? sharedM.mats : ownMats!;
  useDisposeOnChange(useMemo(() => (ownMats ?? []).flatMap((m) => m.disposables), [ownMats]));

  // Animation clocks (see animation.ts), pattern / mask flow, screen size: partMaterial.ts tickMaterials.
  const clock = useContext(PlantClockContext);
  useFrame((state) => {
    if (batched) return; // the garden ticks shared materials once (gardenBatch.ts)
    state.gl.getDrawingBufferSize(bufferSize);
    tickMaterials(mats, state.clock.elapsedTime * clock.rate + clock.offset, bufferSize);
  });

  // Meshes drawn once (stem, roots) dry up with the whole plant.
  const whole = list ? 0 : layout.stemWither;
  useEffect(() => mats.forEach((m) => setWither([m.material, m.mix], whole)), [mats, whole]);
  // Flowering habit: how cupped / hooked the petals are in the bud and how hard they flick back opening (bloom.ts).
  useEffect(() => mats.forEach((m) => setBloomHabit([m.material, m.mix], habit.cup, habit.hook, habit.reflex, habit.roll ?? 0, habit.pleat ?? 0)), [mats, habit]);
  // Natural form (bladeForm.ts): the family's ruffle, folds, twist, recurve and relief, against the blade's outline.
  const leafShape = spec.parts.leaves.shape, petalShape = spec.parts.petals.shape, sepalShape = spec.parts.sepals.shape;
  const lookVeins = spec.parts.leaves.material.leaf?.veinCount;
  const leafFormed = def.id === "leaf" && formsLeaf(leafShape.shape);
  const form = useMemo(() => {
    if (formOpen === undefined) return null;
    if (def.id === "petal") return { f: petalForm(classId, petalShape), w: widthProfile("petal", petalShape) };
    if (def.id === "leaf") return { f: leafForm(classId, leafShape, leafPose, lookVeins), w: widthProfile("leaf", leafShape) };
    return { f: sepalForm(classId), w: widthProfile("sepal", sepalShape) };
  }, [formOpen, def.id, classId, petalShape, leafShape, sepalShape, leafPose, lookVeins]);
  useEffect(() => { if (form) mats.forEach((m) => setBladeForm([m.material, m.mix], form.f, form.w)); }, [mats, form]);
  // Leaf pose: arch, droop, fold, twist … and how much each leaf differs (leafPose.ts). A single blade's margin waves
  // come from the natural form instead (its buckling cascade replaces the pose's one sine).
  useEffect(() => { if (def.pose) mats.forEach((m) => setLeafPose([m.material, m.mix], leafFormed ? { ...leafPose, wave: 0 } : leafPose)); }, [mats, leafPose, def.pose, leafFormed]);
  // Dying leaves: how much they get eaten (holes, bitten edges), leafDecay.ts.
  const damage = spec.parts.leaves.shape.damage ?? 0.7;
  useEffect(() => { if (def.pose) mats.forEach((m) => setLeafDamage([m.material, m.mix, m.material.userData.dsDepth], damage)); }, [mats, damage, def.pose]);
  // Scatter death: the whole plant dissolves from the top down (the wave is measured on the finished stem height).
  const stemLen = spec.parts.stem.shape.length;
  useEffect(() => mats.forEach((m) => setDissolve([m.material, m.mix, m.halo], layout.dissolve, stemLen)), [mats, layout.dissolve, stemLen]);

  // Growth without re-rendering (PlantDriver): the geometries now drawn by the once-drawn meshes (stem, roots) may be
  // newer than `geos`; free them once React's own take over.
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const mixes = useRef<(THREE.Mesh | null)[]>([]);
  const slices = useMemo(() => new Set<BatchSlice>(), []);
  const copyUpdates = useMemo(() => new Set<{ current: CopyUpdate }>(), []);
  const drawn = useRef(geos);
  useLayoutEffect(() => {
    if (drawn.current !== geos) drawn.current.forEach((g) => { if (g.own && !geos.includes(g)) g.geometry.dispose(); });
    drawn.current = geos;
  }, [geos]);
  const fast = useContext(FastContext);
  const update = useRef<FastUpdate>(() => false);
  update.current = (L, A) => {

    // what the geometry is built from must be the same (the layout itself only for the live stem / roots)
    const cur = drawn.current;
    const live = !list && cur.length > 0 && cur.every((g) => g.live);
    if (def.inputs(spec, L).some((x, i) => !Object.is(x, inputs[i]) && !(live && x === L))) return false;
    if (!list) {
      if (rings) {
        // stem in the shader: only the rings change, unless the tube sizes did (a new flower's pedicel, …)
        if (tubesKey(L.stemTubes) !== ringKey) return false;
        writeStemRings(rings, L.stemTubes);
      } else if (live) {
        const next = build(L);
        if (next.length !== cur.length || liveKey(next) !== liveKey(cur) || meshes.current.length < next.length) {
          next.forEach((g) => { if (g.own) g.geometry.dispose(); });
          return false;
        }
        next.forEach((g, i) => {
          if (meshes.current[i]) meshes.current[i]!.geometry = g.geometry;
          if (mixes.current[i]) mixes.current[i]!.geometry = g.geometry;
        });
        cur.forEach((g) => { if (g.own) g.geometry.dispose(); });
        drawn.current = next;
      }
      mats.forEach((m) => setWither([m.material, m.mix], L.stemWither));
    } else {
      const d: CopyData = { matrices: A[list], anchors: A.anchors[list], wither: A.wither[list], unfold: A.unfold[list], bloom: A.bloom[list], tint: A.tint[list], gone: A.gone[list] };
      if (batched) {
        if (slices.size === 0 && geos.length > 0) return false;
        for (const s of slices) {
          Object.assign(s, d, { dissolve: L.dissolve });
          batcher!.set(s);
        }
      } else {
        // drawn by the part itself (not batched): rewrite its instanced meshes while the copy counts stay
        if (copyUpdates.size === 0 && geos.length > 0 && d.matrices.length > 0) return false;
        for (const u of copyUpdates) if (!u.current(d)) return false;
        if (rig) updateFusedRig(rig, A.fused, A.heads.length);
      }
    }
    mats.forEach((m) => setDissolve([m.material, m.mix, m.halo], L.dissolve, stemLen));
    return true;
  };
  useLayoutEffect(() => {
    if (!fast) return;
    fast.add(update);
    return () => { fast.delete(update); };
  }, [fast]);

  // Part picking (player editor): report hover and clicks; hovering fades the other parts (scene/PartFocus.tsx, which finds this part's meshes by userData.pickPart).
  const pick = useContext(PartPickContext);
  const tag = pick ? { userData: { pickPart: def.part } } : {};
  const events = pick
    ? {
        onPointerOver: (e: { stopPropagation: () => void }) => { e.stopPropagation(); pick.onHover(def.part); },
        onPointerOut: () => pick.onHover(null),
        onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); pick.onPick(def.part); },
      }
    : {};

  if (!list)
    return (
      <group name={def.id} {...events} {...tag}>
        {geos.map((g, i) => (
          <group key={i}>
            <mesh ref={(m) => { meshes.current[i] = m; }} geometry={g.geometry} material={mats[i].material} customDepthMaterial={mats[i].material.userData.dsDepth} castShadow frustumCulled={!g.geometry.userData.stemRings} />
            {mats[i].mix && <mesh ref={(m) => { mixes.current[i] = m; }} geometry={g.geometry} material={mats[i].mix!} renderOrder={1} frustumCulled={!g.geometry.userData.stemRings} />}
          </group>
        ))}
      </group>
    );
  // Small parts cast no shadow in the garden (perfFlags lightShadows): a center, bud or fruit is a few pixels there and
  // its shadow falls inside the petals' and leaves' own; the shadow pass of ~25 such batches cost ~5 ms (2026-12-12).
  const shadow = !(PERF.lightShadows && SMALL_PARTS.has(def.id));
  const batch = batched ? { clock, dissolve: layout.dissolve, wind: share ? windRow : undefined, slices, shadow } : undefined;
  const w = { anchors: assembly.anchors[list], wither: assembly.wither[list], unfold: assembly.unfold[list], bloom: assembly.bloom[list], tint: assembly.tint[list], gone: assembly.gone[list] };
  return (
    <group name={def.id} {...events} {...tag}>
      {geos.map((g, i) => (
        <group key={i}>
          <Part geometry={g.geometry} mats={mats[i]} matrices={assembly[list]} {...w} batch={batch && { ...batch, lod: lods?.[i] }} updates={copyUpdates} />
        </group>
      ))}
    </group>
  );
}

/** The Flower Builder's plant (the settings in the store). */
export default function Plant() {
  const spec = usePlant((s) => s.spec);
  return <PlantView spec={spec} />;
}

/** One plant drawn from its settings: used by the builder and, once per sown plant, by the Digital Garden. */
/**
 * Garden Styling by care (2026-12-11): the plant's plain look, and which organs came out styled (assemble.ts
 * `styled`). Each part is drawn twice: its styled copies in the designed parts, the rest in `plain`. The stem and
 * roots (one piece each) go with `stem`.
 */
export interface OrganStyle {
  plain: PlantSpec["parts"];
  styled: (seed: number, born: number) => number;
  stem: boolean;
}
const subsets = new WeakMap<Assembly, [Assembly, Assembly]>();
/** The styled copies and the plain ones of an assembly, as two assemblies (cached). */
function splitAssembly(a: Assembly): [Assembly, Assembly] {
  let out = subsets.get(a);
  if (out) return out;
  const pick = (want: boolean): Assembly => {
    const b = { ...a, anchors: { ...a.anchors }, wither: { ...a.wither }, unfold: { ...a.unfold }, bloom: { ...a.bloom }, tint: { ...a.tint }, gone: { ...a.gone }, fused: null, styled: null } as Assembly;
    for (const L of Object.keys(a.anchors) as AnchoredList[]) {
      const f = a.styled![L];
      if (f.every((v) => v === want)) continue; // all of this list: as it is
      const keep = (_: unknown, i: number) => f[i] === want;
      (b as unknown as Record<string, unknown>)[L] = a[L].filter(keep);
      b.anchors[L] = a.anchors[L].filter(keep);
      b.wither[L] = a.wither[L].filter(keep);
      b.unfold[L] = a.unfold[L].filter(keep);
      b.bloom[L] = a.bloom[L].filter(keep);
      b.tint[L] = a.tint[L].filter(keep);
      b.gone[L] = a.gone[L].filter(keep);
    }
    return b;
  };
  out = [pick(true), pick(false)];
  subsets.set(a, out);
  return out;
}

/** Topiary (garden): which points of the plant (plant space) to keep; the rest is cut away (layout.ts clipLayout). */
export type PlantClip = (p: THREE.Vector3, stem: boolean) => boolean;
type PlantViewProps = { spec: PlantSpec; driver?: PlantDriver; organStyle?: OrganStyle; clip?: PlantClip };
/** Re-renders only when one of its inputs is a new object (perfFlags memoViews): the garden re-renders its plant
 *  views far more often than their plants change (2026-12-12 audit: ~1 700 part renders per garden step). */
export const PlantView = memo(PlantViewImpl, (a: PlantViewProps, b: PlantViewProps) =>
  PERF.memoViews && a.spec === b.spec && a.driver === b.driver && a.organStyle === b.organStyle && a.clip === b.clip);
function PlantViewImpl({ spec: given, driver, organStyle, clip }: PlantViewProps) {
  // the global Rendering (renderStyle.ts): one look for every plant
  const render = useRenderStyle();
  const spec = useMemo(() => withRender(given, render), [given, render]);
  const plainSpec = useMemo(() => (organStyle ? withRender({ ...given, parts: organStyle.plain }, render) : null), [given, render, organStyle?.plain]); // eslint-disable-line react-hooks/exhaustive-deps
  // read through a ref, so a new rule (more care recorded) doesn't lay the plant out again; organs already grown keep
  // the look they were born with, as the history they are read from doesn't change
  const styleRef = useRef(organStyle);
  styleRef.current = organStyle;
  const p = spec.parts;

  // Growing State: the plant on the chosen day (growth.ts), or the finished plant when off.
  const gr = spec.growth;
  const { timing, classId } = useMemo(() => timingOf(gr, shapesOf(spec)), [gr.auto, gr.timing, spec.architecture, p.stem.shape, p.leaves.shape, p.petals.shape, p.fruit.shape, p.center.shape]);
  // the bud the flower comes from decides how it opens (plant/budForm.ts)
  const budSpec = useMemo(() => budSpecOf(p.sepals.shape, p.petals.shape, p.center.shape, classId), [p.sepals.shape, p.petals.shape, p.center.shape, classId]);
  const habit = useMemo(() => withBudOpening(habitOf(gr.habit, classId), budSpec, !!gr.habit), [gr.habit, classId, budSpec]);
  const budOpts = useMemo(() => ({ variation: budSpec.variation, droop: budSpec.droop }), [budSpec.variation, budSpec.droop]);
  const leafPose = useMemo(() => leafPoseOf(p.leaves.shape.pose, classId), [p.leaves.shape.pose, classId]);
  // Scatter death: one flower blows away over ~3 s of Play (gr.speed = seconds for the whole life).
  const blowDays = ((timing.life + timing.decline) / Math.max(1, gr.speed)) * 3;
  // The plant on a day: layout, then assembly. Kept apart so a change that doesn't move anything (petal look, …)
  // doesn't lay the plant out again. With a driver (garden) the day comes from it, not from the settings.
  const layoutOn = useMemo(
    () => (day: number) =>
      spec.vine
        ? vineLayout(shapesOf(spec), spec.vine, day, spec.look)
        : clip
          ? clipLayout(layoutPlant(shapesOf(spec), gr.on ? makeGrower(timing, day, p.stem.shape.length, gr.death, blowDays) : undefined, spec.look), clip, p.leaves.shape.size)
          : layoutPlant(shapesOf(spec), gr.on ? makeGrower(timing, day, p.stem.shape.length, gr.death, blowDays) : undefined, spec.look),
    // Only the settings that move things around; petal colors, center looks etc. don't change the layout.
    [gr.on, timing, gr.death, blowDays, spec.look, spec.vine, clip, p.stem.shape, p.leaves.shape, spec.architecture, p.sepals.shape.budCount, p.petals.shape.size, p.fruit.shape.count, p.fruit.shape.size, p.fruit.shape.hang], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const fusedFlower = flowerFused(spec);
  // a melted whole flower can't be split petal by petal: the whole plant goes with its stem then
  const byOrgan = !!organStyle && !fusedFlower;
  const windSpec = spec.plantAnimation.wind ?? WIND_DEFAULT.wind;
  const windDirSpec = spec.plantAnimation.windDir ?? WIND_DEFAULT.windDir;
  const assembleOn = useMemo(
    () => (layout: PlantLayout) => {
      // Blown petals ride the plant's wind (only matters while they fly, so it's only read then).
      const blowing = layout.flowers.some((f) => (f.blow ?? 0) > 0);
      const wind = blowing ? { amount: windSpec, dir: THREE.MathUtils.degToRad(windDirSpec) } : { amount: 0, dir: 0 };
      return assemble(shapesOf(spec), layout, wind, { fusedFlower, habit, bud: budOpts, styled: byOrgan ? (seed, born) => styleRef.current?.styled(seed, born) ?? 1 : undefined });
    },
    [p.petals.shape, p.center.shape.size, p.sepals.shape.count, windSpec, windDirSpec, fusedFlower, habit, budOpts, byOrgan], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const day = driver ? driver.day : gr.day;
  const st = useRef<{ layoutOn?: typeof layoutOn; assembleOn?: typeof assembleOn; day?: number; layout?: PlantLayout; assembly?: Assembly; laidFor?: PlantLayout; stale: PlantLayout[] }>({ stale: [] });
  const cur = st.current;
  if (!cur.layout || cur.layoutOn !== layoutOn || cur.day !== day) {
    if (cur.layout) cur.stale.push(cur.layout);
    Object.assign(cur, { layoutOn, day, layout: layoutOn(day) });
  }
  if (!cur.assembly || cur.assembleOn !== assembleOn || cur.laidFor !== cur.layout) Object.assign(cur, { assembleOn, laidFor: cur.layout, assembly: assembleOn(cur.layout!) });
  const layout = cur.layout!;
  const assembly = cur.assembly!;
  // Garden look change (fade.ts): the front starts at the top of the plant as it stands now.
  const fadeCtx = useContext(FadeContext);
  if (fadeCtx) {
    let top = 0.05;
    for (const t of layout.stemTubes) top = Math.max(top, t.curve.getPoint(1).y);
    for (const f of layout.flowers) top = Math.max(top, f.position.y);
    for (const b of layout.buds) top = Math.max(top, b.position.y);
    fadeCtx.top = top;
  }

  // Growth without re-rendering (PlantDriver): lay out the new day and hand it to every part; re-render only if one
  // of them can't take it as it is.
  const fast = useMemo(() => new Set<{ current: FastUpdate }>(), []);
  const fastPlain = useMemo(() => new Set<{ current: FastUpdate }>(), []);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  useLayoutEffect(() => {
    if (!driver) return;
    driver.apply = (d: number) => {
      driver.day = d;
      const s = st.current;
      if (!s.layoutOn || !s.assembleOn || s.day === d) return;
      const was = s.layout!;
      const layout = s.layoutOn(d);
      const assembly = s.assembleOn(layout);
      Object.assign(s, { day: d, layout, assembly, laidFor: layout });
      let ok = true;
      const [yes, no] = assembly.styled ? splitAssembly(assembly) : [assembly, assembly];
      for (const u of fast) if (!u.current(layout, yes)) ok = false;
      for (const u of fastPlain) if (!u.current(layout, no)) ok = false;
      if (!ok) rerender();
      // the parts draw the new stem / roots now (or after that re-render): free the old ones
      disposeLayout(was);
    };
    return () => { driver.apply = undefined; };
  }, [driver, fast, fastPlain]);
  // A layout replaced during a render (new settings) may be one only the driver drew: free its stem / roots once the
  // new one is on screen (freeing one twice does nothing).
  useLayoutEffect(() => {
    const s = st.current;
    for (const l of s.stale) if (l !== s.layout) disposeLayout(l);
    s.stale = [];
  });
  // the newest layout may be one React never saw: free its stem / roots too when the plant goes
  useEffect(() => () => { const l = st.current.layout; if (l) disposeLayout(l); }, []);
  useDisposeOnChange(useMemo(() => [{ dispose: () => disposeLayout(layout) }], [layout]));

  // What acts on the whole plant (animation.ts): the stem's sway and glitch, which every other part follows so it
  // stays attached, and the whole-plant glitch (spec.plantAnimation).
  const sa = p.stem.animation;
  const stemSway = sa.type === "sway" ? sa.amount : 0;
  const stemGlitch = sa.type === "glitch" ? sa.amount : 0;
  const plant = useMemo<PlantMotion>(
    () => ({ stemSway, stemGlitch, stemGlitchBlock: sa.glitchBlock, stemSpeed: sa.speed, stemLength: p.stem.shape.length, whole: spec.plantAnimation }),
    [stemSway, stemGlitch, sa.glitchBlock, sa.speed, p.stem.shape.length, spec.plantAnimation],
  );

  if (organStyle && plainSpec && byOrgan) {
    // two passes: the styled copies in the designed parts, the plain ones in the plain look; stem and roots in one
    const [yes, no] = assembly.styled ? splitAssembly(assembly) : [assembly, null];
    const pass = (sp: PlantSpec, a: Assembly | null, styled: boolean) =>
      PART_MESHES.filter((def) => (def.place(sp).list ? a !== null : organStyle.stem === styled)).map((def) => (
        <PartMesh key={(styled ? "s-" : "p-") + def.id} def={def} spec={sp} layout={layout} assembly={a ?? assembly} plant={plant} habit={habit} leafPose={leafPose} classId={classId} />
      ));
    return (
      <group>
        <FastContext.Provider value={driver ? fast : null}>{pass(spec, yes, true)}</FastContext.Provider>
        <FastContext.Provider value={driver ? fastPlain : null}>{pass(plainSpec, no, false)}</FastContext.Provider>
      </group>
    );
  }
  // a melted whole flower (no split): the whole plant styled or plain, with its stem
  const whole = organStyle && plainSpec && !organStyle.stem ? plainSpec : spec;
  return (
    <FastContext.Provider value={driver ? fast : null}>
      <group>
        {PART_MESHES.map((def) => (
          <PartMesh key={def.id} def={def} spec={whole} layout={layout} assembly={assembly} plant={plant} habit={habit} leafPose={leafPose} classId={classId} />
        ))}
      </group>
    </FastContext.Provider>
  );
}
