// The 3D plant: reads the flower settings from the store and turns them into meshes.
//   layoutPlant()  → where flowers, buds and leaves go (+ the stem tubes)
//   assemble()     → one transform per copy of each part
//   PART_MESHES    → the registry (parts.ts): every mesh runs the same pipeline in <PartMesh>
//   <Instances>    → draws all copies of a mesh in one InstancedMesh (one draw call)
// Each geometry is rebuilt only when its own settings change; materials only when theirs do.
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { usePlant } from "../state/store";
import { layoutPlant, type PlantLayout } from "../plant/layout";
import { assemble, type Assembly } from "../plant/assemble";
import { buildPart, ensureAlong } from "../plant/build";
import { WIND_DEFAULT, shapesOf, type PartName, type PlantSpec } from "../plant/spec";
import { buildPartMaterials, tickMaterials, type PartMaterials } from "./partMaterial";
import type { PlantMotion } from "./animation";
import { PART_MESHES, flowerFused, type PartMeshDef } from "./parts";
import { applyPieceInstancing } from "./pieceInstances";
import { BatchContext, type BatchSlice } from "./gardenBatch";
import { applyFusedRig, disposeFusedRig, makeFusedRig, updateFusedRig } from "./fusedRig";
import { setWither } from "./wither";
import { setDissolve } from "./dissolve";
import { setBloomHabit } from "./bloom";
import { habitOf, type FlowerHabit } from "../plant/habit";
import { leafPoseOf, type LeafPose } from "../plant/leafPose";
import { leafMaxHalf } from "../plant/leaf";
import { setLeafPose } from "./leafPose";
import { setLeafDamage } from "./leafDecay";
import { makeGrower, timingOf } from "../plant/growth";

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

/** Free GPU memory for geometries/materials we no longer show. */
function useDisposeOnChange(items: { dispose: () => void }[]) {
  useEffect(() => () => items.forEach((x) => x.dispose()), [items]);
}

const tintColor = new THREE.Color();

/** Draws `geometry` once per matrix, as a single InstancedMesh. */
function Instances({ geometry, material, matrices, anchors, wither, unfold, bloom, tint, gone, castShadow = true, renderOrder = 0 }: {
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
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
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
    if (tint.some((v) => v !== 0) || mesh.instanceColor) {
      tint.forEach((v, i) => mesh.setColorAt(i, tintColor.setRGB(1 + v, 1 + v * 0.9, 1 + v * 0.6)));
      mesh.instanceColor!.needsUpdate = true;
    }
    // geometry/material are constructor args: changing them makes a new mesh that needs its matrices again.
  }, [matrices, anchors, wither, unfold, bloom, tint, gone, geometry, material]);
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
function BatchedInstances({ geometry, material, matrices, anchors, wither, unfold, bloom, tint, gone, castShadow = true, renderOrder = 0, clock, dissolve }: {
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
}) {
  const batcher = useContext(BatchContext)!;
  const marker = useRef<THREE.Group>(null);
  const slice = useRef<BatchSlice | null>(null);
  const base = (geometry.userData.sharedFrom as THREE.BufferGeometry | undefined) ?? geometry;
  useLayoutEffect(() => {
    const s: BatchSlice = (slice.current ??= { base, material, castShadow, renderOrder, marker: marker.current!, matrices, anchors, wither, unfold, bloom, tint, gone, clock, dissolve });
    Object.assign(s, { base, material, castShadow, renderOrder, marker: marker.current!, matrices, anchors, wither, unfold, bloom, tint, gone });
    batcher.set(s);
  }, [batcher, base, material, castShadow, renderOrder, matrices, anchors, wither, unfold, bloom, tint, gone]); // eslint-disable-line react-hooks/exhaustive-deps
  // clock and dissolve are read every frame, so changing them needs no rewrite of the copies
  useLayoutEffect(() => {
    if (!slice.current) return;
    slice.current.clock = clock;
    slice.current.dissolve = dissolve;
  }, [clock, dissolve]);
  useEffect(() => () => { if (slice.current) batcher.remove(slice.current); }, [batcher]);
  return <group ref={marker} />;
}

/** A part drawn as instances, plus its Mix layer (material B, mix.ts) and its dream halo shell (a see-through enlarged copy) when it has one. */
function Part({ geometry, mats, matrices, anchors, wither, unfold, bloom, tint, gone, batch }: {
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
  batch?: { clock: { rate: number; offset: number }; dissolve: number };
}) {
  const w = { anchors, wither, unfold, bloom, tint, gone };
  if (batch)
    return (
      <>
        <BatchedInstances geometry={geometry} material={mats.material} matrices={matrices} {...w} {...batch} />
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

// Shared part geometry (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md B: "instances that reference the geometry").
// A part's geometry depends only on its settings (def.inputs + Build), not on the plant: plants of one kind built
// the same petals / leaves / centers once each. Now the vertex buffers are built once per settings and shared;
// three.js keeps one GPU buffer per BufferAttribute, so every plant that references them draws from the same memory.
// Each plant gets a thin wrapper geometry over the shared attributes, because Instances puts its per-copy data
// (anchor, aWither, …) on the geometry. Parts that follow the plant's own layout (stem, roots) aren't shared.
interface SharedGeos { key: unknown[]; pieces: { geometry: THREE.BufferGeometry; color: string }[]; refs: number }
const SHARED = new Map<string, SharedGeos[]>();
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
  e.pieces.forEach((p) => p.geometry.dispose());
}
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

/** One registry entry: source geometry → build → materials → instances. */
function PartMesh({ def, spec, layout, assembly, plant, habit, leafPose }: {
  def: PartMeshDef;
  spec: PlantSpec;
  layout: PlantLayout;
  assembly: Assembly;
  plant: PlantMotion;
  habit: FlowerHabit;
  leafPose: LeafPose;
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
  const build = () => {
    const src = def.source(spec, layout);
    const live = !!src.borrowed;
    return src.pieces.map(({ geometry, color }) => {
      if (src.built || ps.build.mode === "smooth") return { geometry: ensureAlong(geometry, def.axis), color, own: !src.borrowed, live };
      // A growing stem / roots are melted again every frame: keep that quick with a coarser grid.
      const build = live && layout.growing && ps.build.mode === "fused" ? { ...ps.build, detail: Math.min(ps.build.detail, GROWING_DETAIL) } : ps.build;
      const out = buildPart(geometry, { spec: build, color, axis: def.axis, fine, instanced });
      if (!src.borrowed) geometry.dispose();
      return { geometry: ensureAlong(out, def.axis), color, own: true, live };
    });
  };
  const shared = useMemo(
    () => (shareable ? sharedGeos(def.id, [...inputs, ps.build, fine], () => build().map(({ geometry, color }) => ({ geometry, color }))) : null),
    [shareable, ...inputs, ps.build, fine], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    if (!shared) return;
    shared.refs++;
    return () => {
      shared.refs--;
      // let a remount (or a plant of the same kind mounting right after) pick it up before freeing it
      setTimeout(() => { if (shared.refs === 0) dropShared(def.id, shared); }, 1000);
    };
  }, [shared, def.id]);
  const geos = useMemo(
    () => (shared ? shared.pieces.map(({ geometry, color }) => ({ geometry: wrapGeometry(geometry), color, own: true, live: false, wrapped: true })) : build()),
    [shared, ...(shared ? [] : [...inputs, ps.build, fine, instanced])], // eslint-disable-line react-hooks/exhaustive-deps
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
  const geosKey = useMemo(() => (geos.length > 0 && geos.every((g) => g.live) ? `live:${geos.length}:${geos.map((g) => `${g.geometry.hasAttribute("color")}${!!g.geometry.userData.pieceInstanced}`).join()}` : geos), [geos]);
  // Garden batching: parts drawn as copies (list), shared geometry, not the fused-flower rig.
  const batcher = useContext(BatchContext);
  const batched = !!batcher && !!shared && !!list && !rigged;
  const plantKey = useMemo(() => JSON.stringify(plant), [plant]);
  const buildMats = (pieces: { geometry: THREE.BufferGeometry; color: string }[]) =>
      pieces.map(({ geometry, color }) => {
        // Pieces, blades and buds carry their colors in the geometry; the rest use one color.
        const vertexColors = geometry.hasAttribute("color");
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const pm = buildPartMaterials(
          ps.material,
          { vertexColors, color: vertexColors ? undefined : color, doubleSide: def.doubleSide, petal: def.id === "petal" && list === "petals", roughness: def.roughness, paint: ps.color, size, bounds: geometry.boundingSphere!, haloGeometry: def.halo ? geometry : undefined },
          { spec: anim, part: def.part, kind, size: animSize ?? size, plant, follow: def.follow },
          ps.mix,
          def.unfold ? size : undefined,
          def.bloom && list === "petals" ? size : undefined,
          growing,
          def.pose ? { length: size, half: poseHalf, across: geometry.hasAttribute("aAcross") } : undefined,
        );
        if (geometry.userData.pieceInstanced) applyPieceInstancing([pm.material, pm.mix, pm.halo]);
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
    [sharedM, geosKey, ps.material, ps.color, ps.mix, anim, kind, size, animSize, plant, def, list, growing, rig, poseHalf], // eslint-disable-line react-hooks/exhaustive-deps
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
  useEffect(() => mats.forEach((m) => setBloomHabit([m.material, m.mix], habit.cup, habit.hook, habit.reflex)), [mats, habit]);
  // Leaf pose: arch, droop, fold, twist … and how much each leaf differs (leafPose.ts).
  useEffect(() => { if (def.pose) mats.forEach((m) => setLeafPose([m.material, m.mix], leafPose)); }, [mats, leafPose, def.pose]);
  // Dying leaves: how much they get eaten (holes, bitten edges), leafDecay.ts.
  const damage = spec.parts.leaves.shape.damage ?? 0.7;
  useEffect(() => { if (def.pose) mats.forEach((m) => setLeafDamage([m.material, m.mix, m.material.userData.dsDepth], damage)); }, [mats, damage, def.pose]);
  // Scatter death: the whole plant dissolves from the top down (the wave is measured on the finished stem height).
  const stemLen = spec.parts.stem.shape.length;
  useEffect(() => mats.forEach((m) => setDissolve([m.material, m.mix, m.halo], layout.dissolve, stemLen)), [mats, layout.dissolve, stemLen]);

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
            <mesh geometry={g.geometry} material={mats[i].material} customDepthMaterial={mats[i].material.userData.dsDepth} castShadow />
            {mats[i].mix && <mesh geometry={g.geometry} material={mats[i].mix!} renderOrder={1} />}
          </group>
        ))}
      </group>
    );
  const batch = batched ? { clock, dissolve: layout.dissolve } : undefined;
  const w = { anchors: assembly.anchors[list], wither: assembly.wither[list], unfold: assembly.unfold[list], bloom: assembly.bloom[list], tint: assembly.tint[list], gone: assembly.gone[list] };
  return (
    <group name={def.id} {...events} {...tag}>
      {geos.map((g, i) => (
        <group key={i}>
          <Part geometry={g.geometry} mats={mats[i]} matrices={assembly[list]} {...w} batch={batch} />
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
export function PlantView({ spec }: { spec: PlantSpec }) {
  const p = spec.parts;

  // Growing State: the plant on the chosen day (growth.ts), or the finished plant when off.
  const gr = spec.growth;
  const { timing, classId } = useMemo(() => timingOf(gr, shapesOf(spec)), [gr.auto, gr.timing, spec.architecture, p.stem.shape, p.leaves.shape, p.petals.shape, p.fruit.shape, p.center.shape]);
  const habit = useMemo(() => habitOf(gr.habit, classId), [gr.habit, classId]);
  const leafPose = useMemo(() => leafPoseOf(p.leaves.shape.pose, classId), [p.leaves.shape.pose, classId]);
  // Scatter death: one flower blows away over ~3 s of Play (gr.speed = seconds for the whole life).
  const blowDays = ((timing.life + timing.decline) / Math.max(1, gr.speed)) * 3;
  const grower = useMemo(() => (gr.on ? makeGrower(timing, gr.day, p.stem.shape.length, gr.death, blowDays) : undefined), [gr.on, gr.day, timing, p.stem.shape.length, gr.death, blowDays]);

  const layout = useMemo(
    () => layoutPlant(shapesOf(spec), grower),
    // Only the settings that move things around; petal colors, center looks etc. don't change the layout.
    [grower, p.stem.shape, p.leaves.shape, spec.architecture, p.sepals.shape.budCount, p.petals.shape.size, p.fruit.shape.count, p.fruit.shape.size, p.fruit.shape.hang],
  );
  // Blown petals ride the plant's wind (only matters while they fly, so it's only read then).
  const blowing = layout.flowers.some((f) => (f.blow ?? 0) > 0);
  const windAmt = blowing ? (spec.plantAnimation.wind ?? WIND_DEFAULT.wind) : 0;
  const windDir = blowing ? THREE.MathUtils.degToRad(spec.plantAnimation.windDir ?? WIND_DEFAULT.windDir) : 0;
  const fusedFlower = flowerFused(spec);
  const assembly = useMemo(
    () => assemble(shapesOf(spec), layout, { amount: windAmt, dir: windDir }, { fusedFlower, habit }),
    [layout, p.petals.shape, p.center.shape.size, p.sepals.shape.count, windAmt, windDir, fusedFlower, habit],
  );
  useDisposeOnChange(useMemo(() => (layout.rootGeometry ? [layout.stemGeometry, layout.rootGeometry] : [layout.stemGeometry]), [layout]));

  // What acts on the whole plant (animation.ts): the stem's sway and glitch, which every other part follows so it
  // stays attached, and the whole-plant glitch (spec.plantAnimation).
  const sa = p.stem.animation;
  const stemSway = sa.type === "sway" ? sa.amount : 0;
  const stemGlitch = sa.type === "glitch" ? sa.amount : 0;
  const plant = useMemo<PlantMotion>(
    () => ({ stemSway, stemGlitch, stemGlitchBlock: sa.glitchBlock, stemSpeed: sa.speed, stemLength: p.stem.shape.length, whole: spec.plantAnimation }),
    [stemSway, stemGlitch, sa.glitchBlock, sa.speed, p.stem.shape.length, spec.plantAnimation],
  );

  return (
    <group>
      {PART_MESHES.map((def) => (
        <PartMesh key={def.id} def={def} spec={spec} layout={layout} assembly={assembly} plant={plant} habit={habit} leafPose={leafPose} />
      ))}
    </group>
  );
}
