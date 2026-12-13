// Vine 藤蔓 (owner, 2026-12-09): a Construct plant grown as a vine along a stroke painted on the garden's shapes
// (garden/vine.ts grows the skeleton, after VineGeneratorThreeJS / VegetationGeneratorThreeJS ivy). This turns the
// skeleton into an ordinary PlantLayout on a given day, so the plant's own stem, leaves and flowers (shapes, colours,
// Lab looks, batching, stems in the shader) draw the vine exactly as they draw the plant.
//
// Growth: every path point, leaf and flower has a birth time (0 – 1 of VINE_DAYS). The tubes are always the same
// list (each one trimmed to its grown length), so the garden updates them in place without a re-render.
import * as THREE from "three";
import { easeOut, hash01 } from "./growth";
import { makeLayout, tube, type Placement, type PlantLayout, type StemTube } from "./layout";
import type { PlantLook, PlantShapes } from "./spec";

/** Garden days a vine takes to grow out fully. */
export const VINE_DAYS = 60;

export interface VinePath {
  pts: number[]; // x, y, z per point
  born: number[]; // 0 – 1 per point
  depth: number; // 0 = main stem, 1 = branch, 2 = side branch
  /** Tube segments along it (missing = by depth); a stem that winds many times needs more (play/Title.tsx). */
  segs?: number;
}
export interface VineOrgan {
  p: [number, number, number];
  n: [number, number, number]; // surface normal (outward)
  d: [number, number, number]; // leaves: the direction the blade points
  born: number;
}
export interface VineSkeleton {
  paths: VinePath[];
  leaves: VineOrgan[];
  flowers: VineOrgan[];
}

/** A curve shown only up to `end` (0 – 1) of its length. */
class Trimmed extends THREE.Curve<THREE.Vector3> {
  constructor(private base: THREE.Curve<THREE.Vector3>, private end: number) {
    super();
  }
  getPoint(t: number, out = new THREE.Vector3()) {
    return this.base.getPointAt(Math.min(1, t * this.end), out);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const curves = new WeakMap<VinePath, THREE.CatmullRomCurve3>();

/** look: the environment (environment.ts lookOf), as for plants: stem thickness, leaf and flower size, how open the
 *  flowers are and how far they turn to the sun. How long and full it grows is the skeleton's (VineView). */
export function vineLayout(spec: PlantShapes, vine: VineSkeleton, day: number, look?: PlantLook): PlantLayout {
  // how far it gets (the same skeleton, less of it grown): poor conditions keep it shorter, never a different form
  const reach = Math.min(1, Math.max(0.35, (look?.height ?? 1) ** 0.6 * (look?.vigor ?? 1) ** 0.3));
  const u = (day / VINE_DAYS) * reach;
  // how full: with little vigor some leaves and flowers stay away (the same ones each time)
  const fullK = Math.min(1, look?.vigor ?? 1);
  const th = spec.stem.thickness * (look?.thick ?? 1);
  const leafK = look?.leaf ?? 1, flowerK = look?.flower ?? 1, openK = look?.open ?? 1, face = look?.face ?? 0;
  const sa = ((look?.sunDir ?? 0) * Math.PI) / 180;
  const sunAxis = new THREE.Vector3(Math.cos(sa), 1, Math.sin(sa)).normalize(); // the sun ~45° up
  const tubes: StemTube[] = vine.paths.map((path) => {
    let c = curves.get(path);
    if (!c) {
      const v: THREE.Vector3[] = [];
      for (let i = 0; i < path.pts.length; i += 3) v.push(new THREE.Vector3(path.pts[i], path.pts[i + 1], path.pts[i + 2]));
      c = new THREE.CatmullRomCurve3(v);
      curves.set(path, c);
    }
    // grown fraction: how many of its points are born, eased between them
    const b = path.born, n = b.length;
    let k = 0;
    while (k < n && b[k] <= u) k++;
    const e = k >= n ? 1 : k === 0 ? 0 : (k - 1 + (u - b[k - 1]) / Math.max(1e-4, b[k] - b[k - 1])) / (n - 1);
    const grown = Math.max(0.001, e);
    const r = th * (path.depth === 0 ? 0.6 : path.depth === 1 ? 0.38 : 0.26) * Math.min(1, e * 6 + 0.02);
    const segs = path.segs ?? (path.depth === 0 ? 48 : path.depth === 1 ? 20 : 12);
    return tube(new Trimmed(c, grown), r, r * 0.55, segs, 6, e < 0.999 ? 0.7 : 0);
  });

  const leaves: Placement[] = [];
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  vine.leaves.forEach((o, i) => {
    // every organ is always listed (unborn ones at a speck), so the copy counts stay and growing never rebuilds
    const t = Math.max(0, (u - o.born) / 0.05);
    const seed = 101 + i * 37;
    x.fromArray(o.d).normalize();
    y.fromArray(o.n).addScaledVector(x, -x.dot(y.fromArray(o.n))).normalize();
    z.crossVectors(x, y);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const shown = hash01(seed, 5) < 0.4 + 0.6 * fullK ? 1 : 0;
    const size = Math.max(1e-4, shown * easeOut(t) * (0.35 + 0.2 * hash01(seed, 2)) * leafK);
    leaves.push({ position: new THREE.Vector3().fromArray(o.p), quaternion: q, scale: size, openness: 0, wither: 0, unfold: smooth((t - 0.15) / 0.7), tint: (hash01(seed, 3) - 0.5) * 0.12, seed });
  });
  const flowers: Placement[] = [];
  vine.flowers.forEach((o, i) => {
    const t = Math.max(0, (u - o.born) / 0.08);
    const seed = 11 + i * 977;
    // facing out from the surface and up, turned toward the sun as much as it is sunny
    const dir = new THREE.Vector3().fromArray(o.n).addScaledVector(UP, 0.6).normalize().lerp(sunAxis, face).normalize();
    flowers.push({
      position: new THREE.Vector3().fromArray(o.p),
      quaternion: new THREE.Quaternion().setFromUnitVectors(UP, dir),
      scale: t > 0 && hash01(seed, 5) < 0.3 + 0.7 * fullK ? (0.35 + 0.4 * smooth(t)) * (0.85 + 0.3 * hash01(seed, 2)) * flowerK : 1e-4,
      openness: smooth((t - 0.3) / 0.7) * openK,
      petals: 1, blow: 0, wither: 0, tint: (hash01(seed, 3) - 0.5) * 0.12, seed,
    });
  });
  return makeLayout(tubes, { flowers, buds: [], leaves, fruits: [], cotyledons: [], seeds: [] }, null, 0, 0, true);
}
