// Part registry (部件表): one entry per kind of mesh the plant draws. Plant.tsx loops over this list and runs the
// same pipeline for each entry, so adding a feature to every part (e.g. Growing State) is a one-place change:
//   source geometry (smooth shape) → build (pieces / fused, plant/build.ts) → aAlong → material + color + animation
//   → drawn once per copy in the entry's assemble() list.
// Settings come from spec.parts[entry.part]. Two parts cover two meshes each:
//   stem   → the stem tubes and the receptacles (花托) under each flower
//   sepals → the sepals and the buds (花蕾)
//   fruit  → the fruits and their husks (宿萼, the calyx left on the fruit)
import * as THREE from "three";
import type { PlantSpec, PartName } from "../plant/spec";
import type { PlantLayout } from "../plant/layout";
import type { AnchoredList } from "../plant/assemble";
import type { BuildAxis } from "../plant/build";
import type { AnimKind } from "./animation";
import { buildPetalGeometry } from "../plant/petal";
import { buildCenter } from "../plant/center";
import { classify, type ClassId } from "../plant/taxonomy";
import { shapesOf } from "../plant/spec";

/** The plant's family (for the center's automatic form), once per spec object. */
const CLASS_OF = new WeakMap<PlantSpec, ClassId>();
function classOf(s: PlantSpec): ClassId {
  let c = CLASS_OF.get(s);
  if (!c) { c = classify(shapesOf(s))[0].cls.id; CLASS_OF.set(s, c); }
  return c;
}
import { buildLeafGeometry } from "../plant/leaf";
import { buildSepalGeometry } from "../plant/sepal";
import { buildBudGeometry } from "../plant/bud";
import { buildFusedFlower } from "../plant/fused";
import { buildFruitGeometry, buildHuskGeometry } from "../plant/fruit";
import { cotyledonSize, seedSize } from "../plant/growth";
import { coreTubes, receptacleRadius } from "../plant/joints";
import { tubesGeometry } from "../plant/layout";

/** A smooth geometry and the Form color it is built with (center types make several, one per color). */
export interface SourcePiece {
  geometry: THREE.BufferGeometry;
  color: string;
}

export interface MeshSource {
  pieces: SourcePiece[];
  /** Already final (skip the Build step), e.g. the whole fused flower. */
  built?: boolean;
  /** The geometry belongs to someone else (the layout's stem tubes): never dispose it. */
  borrowed?: boolean;
  /** Made from the layout's stem for this one mesh: changes every growing frame, and is the mesh's to dispose. */
  live?: boolean;
}

/** Where the copies go and how the mesh moves, which can depend on the settings. */
export interface MeshPlacement {
  /** assemble() list of copies; null = drawn once in plant space (the stem). */
  list: AnchoredList | null;
  kind: AnimKind; // how sway bends it (animation.ts)
  size: number; // length, for color noise scale and animation
  animSize?: number; // animation size when it differs from `size`
}

export interface PartMeshDef {
  id: string;
  part: PartName; // whose build / color / material / animation it uses
  axis: BuildAxis; // which way its length runs
  roughness: number;
  doubleSide?: boolean;
  halo: boolean; // can grow a Dream halo shell
  follow: boolean; // moves with the stem at its anchor (everything but the stem itself)
  /** Sits on the stem: when the stem sways or glitches, it only follows instead of doing it a second time. */
  onStem?: boolean;
  /** A leaf blade: young copies are drawn folded and curled (Growing State, scene/unfold.ts). */
  unfold?: boolean;
  /** A leaf blade: bent into its own pose, each copy a little different (scene/leafPose.ts). */
  pose?: boolean;
  /** A petal: cupped and hooked in while closed, rippling as it opens, curling as it wilts (scene/bloom.ts). */
  bloom?: boolean;
  /** Settings the smooth geometry depends on (memo inputs; build and color driver are added by Plant.tsx). */
  inputs: (spec: PlantSpec, layout: PlantLayout) => unknown[];
  source: (spec: PlantSpec, layout: PlantLayout) => MeshSource;
  /** Always drawn smooth, whatever the part's Build: what holds the rest together (plant/joints.ts). */
  smooth?: boolean;
  /** Only drawn when this says so (default always). */
  on?: (spec: PlantSpec) => boolean;
  place: (spec: PlantSpec) => MeshPlacement;
}

/** Petals fused as a whole flower: one melted shape per flower head instead of separate petals. */
export function flowerFused(spec: PlantSpec): boolean {
  const b = spec.parts.petals.build;
  return b.mode === "fused" && b.flower;
}

const recOf = (s: PlantSpec) => receptacleRadius(shapesOf(s));

export const PART_MESHES: PartMeshDef[] = [
  {
    id: "stem",
    part: "stem",
    axis: "y",
    roughness: 0.7,
    halo: false,
    follow: false,
    inputs: (s, layout) => [layout, s.parts.stem.shape.color],
    source: (s, layout) => ({ pieces: [{ geometry: layout.stemGeometry, color: s.parts.stem.shape.color }], borrowed: true }),
    place: (s) => ({ list: null, kind: "stem", size: s.parts.stem.shape.length }),
  },
  {
    // the core inside a stem built as Pieces / Fused, so its organs always meet a stem (plant/joints.ts)
    id: "stemCore",
    part: "stem",
    axis: "y",
    roughness: 0.7,
    halo: false,
    follow: false,
    smooth: true,
    on: (s) => s.parts.stem.build.mode !== "smooth",
    inputs: (s, layout) => [layout, s.parts.stem.shape.color],
    source: (s, layout) => ({ pieces: [{ geometry: tubesGeometry(coreTubes(layout.stemTubes)), color: s.parts.stem.shape.color }], live: true }),
    place: (s) => ({ list: null, kind: "stem", size: s.parts.stem.shape.length }),
  },
  {
    // discs and axis that carry petals the receptacle doesn't reach (plant/joints.ts flowerJoints)
    id: "joint",
    part: "stem",
    axis: "y",
    roughness: 0.7,
    halo: false,
    follow: true,
    onStem: true,
    smooth: true,
    inputs: (s) => [recOf(s), s.parts.stem.shape.color],
    source: (s) => ({ pieces: [{ geometry: new THREE.SphereGeometry(recOf(s), 12, 6), color: s.parts.stem.shape.color }] }),
    place: (s) => ({ list: "joints", kind: "blob", size: recOf(s) }),
  },
  {
    id: "receptacle",
    part: "stem",
    axis: "y",
    roughness: 0.7,
    halo: true,
    follow: true,
    onStem: true,
    inputs: (s) => [recOf(s), s.parts.stem.shape.color],
    source: (s) => ({
      pieces: [{ geometry: new THREE.SphereGeometry(recOf(s), 16, 10), color: s.parts.stem.shape.color }],
    }),
    place: (s) => ({ list: "receptacles", kind: "blob", size: recOf(s) }),
  },
  {
    id: "leaf",
    part: "leaves",
    unfold: true,
    pose: true,
    axis: "x",
    roughness: 0.55,
    doubleSide: true,
    halo: true,
    follow: true,
    inputs: (s) => [s.parts.leaves.shape],
    source: (s) => ({ pieces: [{ geometry: buildLeafGeometry(s.parts.leaves.shape), color: s.parts.leaves.shape.color }] }),
    place: (s) => ({ list: "leaves", kind: "blade", size: s.parts.leaves.shape.size }),
  },
  {
    id: "petal",
    part: "petals",
    bloom: true,
    axis: "x",
    roughness: 0.55,
    doubleSide: true,
    halo: true,
    follow: true,
    inputs: (s) => {
      const fused = flowerFused(s);
      // The fused flower also depends on the build settings, the center size and the stem thickness.
      return [s.parts.petals.shape, fused, fused && s.parts.center.shape.size, fused && s.parts.stem.shape.thickness];
    },
    source: (s) => {
      const p = s.parts.petals;
      if (!flowerFused(s)) return { pieces: [{ geometry: buildPetalGeometry(p.shape), color: p.shape.color }] };
      const geometry = buildFusedFlower(p.shape, p.build, s.parts.center.shape.size * 0.35, s.parts.stem.shape.thickness * 1.6);
      return { pieces: [{ geometry, color: p.shape.color }], built: true };
    },
    place: (s) => {
      const p = s.parts.petals;
      if (!flowerFused(s)) return { list: "petals", kind: "blade", size: p.shape.size };
      // Fused flower: the reach from the axis to the petal tips.
      return { list: "heads", kind: "blob", size: s.parts.center.shape.size * 0.35 + p.build.stalk + p.shape.size };
    },
  },
  {
    id: "center",
    part: "center",
    axis: "y",
    roughness: 0.8,
    halo: true,
    follow: true,
    // the form follows the plant's family (plant/centerForm.ts), so the family is an input too
    inputs: (s) => [s.parts.center.shape, classOf(s)],
    source: (s) => ({ pieces: buildCenter(s.parts.center.shape, classOf(s)) }),
    place: (s) => {
      const c = s.parts.center.shape;
      return { list: "heads", kind: "blob", size: c.size, animSize: Math.max(c.size, c.height) };
    },
  },
  {
    id: "sepal",
    part: "sepals",
    axis: "x",
    roughness: 0.55,
    doubleSide: true,
    halo: true,
    follow: true,
    inputs: (s) => [s.parts.sepals.shape, s.parts.petals.shape.size],
    source: (s) => ({
      pieces: [{ geometry: buildSepalGeometry(s.parts.sepals.shape, s.parts.petals.shape.size), color: s.parts.sepals.shape.color }],
    }),
    place: (s) => ({ list: "sepals", kind: "blade", size: s.parts.petals.shape.size * 0.45 }),
  },
  {
    id: "bud",
    part: "sepals",
    axis: "y",
    roughness: 0.6,
    halo: true,
    follow: true,
    inputs: (s) => [s.parts.sepals.shape, s.parts.petals.shape, s.parts.center.shape.size, classOf(s)],
    // Buds show the petal color at the top, so pieces start from it.
    source: (s) => ({
      pieces: [{ geometry: buildBudGeometry(s.parts.sepals.shape, s.parts.petals.shape, s.parts.center.shape, classOf(s)), color: s.parts.petals.shape.color }],
    }),
    place: (s) => ({ list: "buds", kind: "blob", size: s.parts.petals.shape.size * 0.6 }),
  },
  {
    id: "fruit",
    part: "fruit",
    axis: "y",
    roughness: 0.35, // shiny skin
    halo: true,
    follow: true,
    inputs: (s) => [s.parts.fruit.shape],
    source: (s) => ({ pieces: [{ geometry: buildFruitGeometry(s.parts.fruit.shape), color: s.parts.fruit.shape.color }] }),
    place: (s) => ({ list: "fruits", kind: "blob", size: s.parts.fruit.shape.size }),
  },
  {
    id: "husk",
    part: "fruit",
    axis: "y",
    roughness: 0.75, // papery
    doubleSide: true,
    halo: false,
    follow: true,
    inputs: (s) => [s.parts.fruit.shape],
    source: (s) => {
      const g = buildHuskGeometry(s.parts.fruit.shape);
      return { pieces: g ? [{ geometry: g, color: s.parts.fruit.shape.huskColor }] : [] };
    },
    place: (s) => ({ list: "fruits", kind: "blob", size: s.parts.fruit.shape.size * 1.3 }),
  },
  // Growing State only (nothing to draw for a finished plant): roots, the seed, the two seed leaves.
  {
    id: "root",
    part: "stem",
    axis: "y",
    roughness: 0.85,
    halo: false,
    follow: false,
    inputs: (_s, layout) => [layout.rootGeometry],
    source: (_s, layout) => ({ pieces: layout.rootGeometry ? [{ geometry: layout.rootGeometry, color: "#d9cbb0" }] : [], borrowed: true }),
    place: (s) => ({ list: null, kind: "stem", size: s.parts.stem.shape.length }),
  },
  {
    id: "seed",
    part: "fruit",
    axis: "y",
    roughness: 0.6,
    halo: false,
    follow: true,
    onStem: true,
    inputs: (s, layout) => [layout.seeds.length > 0, s.parts.stem.shape.length],
    source: (s, layout) => {
      if (layout.seeds.length === 0) return { pieces: [] };
      const g = new THREE.SphereGeometry(seedSize(s.parts.stem.shape.length), 16, 10).scale(0.75, 0.55, 1);
      return { pieces: [{ geometry: g, color: "#7a5a3a" }] };
    },
    place: (s) => ({ list: "seeds", kind: "blob", size: seedSize(s.parts.stem.shape.length) }),
  },
  {
    id: "cotyledon",
    part: "leaves",
    unfold: true,
    axis: "x",
    roughness: 0.55,
    doubleSide: true,
    halo: false,
    follow: true,
    inputs: (s, layout) => [layout.cotyledons.length > 0, s.parts.stem.shape.length, s.parts.leaves.shape.color],
    source: (s, layout) => {
      if (layout.cotyledons.length === 0) return { pieces: [] };
      const leaf = s.parts.leaves.shape;
      // Seed leaves look alike in most plants: a small smooth oval, whatever the true leaves look like.
      const geometry = buildLeafGeometry({ ...leaf, shape: "oval", size: cotyledonSize(s.parts.stem.shape.length) });
      return { pieces: [{ geometry, color: leaf.color }] };
    },
    place: (s) => ({ list: "cotyledons", kind: "blade", size: cotyledonSize(s.parts.stem.shape.length) }),
  },
];
