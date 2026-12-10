// Vine skeleton 藤蔓骨架 (owner, 2026-12-09; after VegetationGeneratorThreeJS ivy.ts): the main stem follows the
// stroke the player painted on the shapes (or the ground); branches leave it to both sides and creep over the
// surface step by step, re-attaching with a ray toward the surface after every step; a branch that walks off an
// edge hangs down under its weight until it finds a surface again (or the ground). Everything is grown up front
// from a seeded random, with a birth time on every point, leaf and flower (plant/vineLayout.ts shows it by day).
import * as THREE from "three";
import { propMeshes, type GardenProp } from "./props";
import type { VineOrgan, VinePath, VineSkeleton } from "../plant/vineLayout";

const STEP = 0.03; // m between path points
const LIFT = 0.012; // the stem sits this far off the surface
const MAX_POINTS = 3000;

export interface VineOptions {
  branches: number; // branches per m of main stem, 0 – 12
  length: number; // branch length, m
  wild: number; // 0 – 1, how much branches wander
  leaves: number; // leaves per m
  flowers: number; // 0 – 1, how many tips and nodes flower
}
export const VINE_DEFAULT: VineOptions = { branches: 6, length: 0.5, wild: 0.5, leaves: 14, flowers: 0.6 };

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** stroke: x, y, z, nx, ny, nz per sample (surface points and normals, in garden space). */
/** groundY: the ground's height in the frame the stroke and props are in (a hosted vine grows in its shape's frame). */
export function growVine(stroke: number[], props: GardenProp[], seed: number, o: VineOptions = VINE_DEFAULT, groundY = 0): VineSkeleton {
  const R = rng(seed);
  const meshes = propMeshes(props);
  const ray = new THREE.Raycaster();
  const up = new THREE.Vector3(0, 1, 0);
  const nm = new THREE.Matrix3();
  /** Nearest surface under `pos` (looking along −n): a shape or the ground. */
  const project = (pos: THREE.Vector3, n: THREE.Vector3): { p: THREE.Vector3; n: THREE.Vector3 } | null => {
    const origin = pos.clone().addScaledVector(n, 0.05);
    const dir = n.clone().negate();
    ray.set(origin, dir);
    ray.far = 0.14;
    let best: { p: THREE.Vector3; n: THREE.Vector3; d: number } | null = null;
    for (const h of ray.intersectObjects(meshes, false)) {
      if (!h.face) continue;
      nm.getNormalMatrix(h.object.matrixWorld);
      const hn = h.face.normal.clone().applyMatrix3(nm).normalize();
      if (hn.dot(dir) > 0) hn.negate();
      best = { p: h.point, n: hn, d: h.distance };
      break;
    }
    // the ground (y = 0)
    if (dir.y < -1e-3) {
      const d = (groundY - origin.y) / dir.y;
      if (d >= 0 && d <= ray.far && (!best || d < best.d)) best = { p: origin.clone().addScaledVector(dir, d), n: up.clone(), d };
    }
    return best;
  };

  // Main stem: the stroke resampled every STEP, lifted off the surface.
  const sp: THREE.Vector3[] = [], sn: THREE.Vector3[] = [];
  for (let i = 0; i + 5 < stroke.length; i += 6) {
    const p = new THREE.Vector3(stroke[i], stroke[i + 1], stroke[i + 2]);
    const n = new THREE.Vector3(stroke[i + 3], stroke[i + 4], stroke[i + 5]).normalize();
    if (sp.length && p.distanceTo(sp[sp.length - 1]) < STEP) continue;
    sp.push(p);
    sn.push(n);
  }
  const mainP: THREE.Vector3[] = [], mainN: THREE.Vector3[] = [];
  for (let i = 0; i < sp.length; i++) {
    // a stroke that jumped across the air (older vines drawn before 2026-12-10) stops at the jump
    if (i > 0 && sp[i].distanceTo(sp[i - 1]) > 0.3 && !project(sp[i].clone().lerp(sp[i - 1], 0.5), sn[i].clone().lerp(sn[i - 1], 0.5).normalize())) break;
    if (i > 0) {
      // fill gaps (a fast stroke) with points on the straight line, re-attached to the surface
      const gap = sp[i].distanceTo(sp[i - 1]);
      for (let k = 1; k < gap / STEP; k++) {
        const t = (k * STEP) / gap;
        const p = sp[i - 1].clone().lerp(sp[i], t), n = sn[i - 1].clone().lerp(sn[i], t).normalize();
        const hit = project(p, n);
        if (!hit) continue; // only on a surface
        mainP.push(hit.p.clone().addScaledVector(hit.n, LIFT));
        mainN.push(hit.n);
      }
    }
    mainP.push(sp[i].clone().addScaledVector(sn[i], LIFT));
    mainN.push(sn[i]);
  }
  if (mainP.length < 2) return { paths: [], leaves: [], flowers: [] };

  // Birth times: the main stem grows out over the first half; branches after their spot on it.
  let mainLen = 0;
  for (let i = 1; i < mainP.length; i++) mainLen += mainP[i].distanceTo(mainP[i - 1]);
  const rate = 0.5 / Math.max(0.3, mainLen); // birth time per m
  const paths: VinePath[] = [];
  const leaves: VineOrgan[] = [];
  const flowers: VineOrgan[] = [];
  let total = 0;
  const arr = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];

  const addPath = (P: THREE.Vector3[], N: THREE.Vector3[], born: number[], depth: number) => {
    paths.push({ pts: P.flatMap((v) => [v.x, v.y, v.z]), born, depth });
    total += P.length;
    // leaves along it, to alternating sides, facing out from the surface
    let next = 0.06, side = R() < 0.5 ? 1 : -1, arc = 0;
    for (let i = 1; i < P.length; i++) {
      arc += P[i].distanceTo(P[i - 1]);
      if (arc < next) continue;
      next = arc + (1 / o.leaves) * (0.7 + 0.6 * R());
      const t = P[i].clone().sub(P[i - 1]).normalize();
      const perp = new THREE.Vector3().crossVectors(N[i], t).normalize().multiplyScalar(side);
      side = -side;
      const d = perp.addScaledVector(t, 0.5).addScaledVector(N[i], 0.35).normalize();
      leaves.push({ p: arr(P[i]), n: arr(N[i]), d: arr(d), born: Math.min(0.97, born[i] + 0.01) });
    }
    // flowers: at the tip, and now and then along it
    const tip = P.length - 1;
    if (depth > 0 && R() < o.flowers) flowers.push({ p: arr(P[tip]), n: arr(N[tip]), d: [0, 1, 0], born: Math.min(0.95, born[tip] + 0.1) });
    for (let i = 8; i < tip - 4; i += 10) if (R() < o.flowers * 0.35) flowers.push({ p: arr(P[i]), n: arr(N[i]), d: [0, 1, 0], born: Math.min(0.95, born[i] + 0.15) });
  };

  /** A branch creeping from `start` along `dir` over the surface. */
  const creep = (start: THREE.Vector3, n0: THREE.Vector3, dir0: THREE.Vector3, len: number, born0: number, depth: number) => {
    const P = [start.clone()], N = [n0.clone()], B = [born0];
    let pos = start.clone(), n = n0.clone();
    const dir = dir0.clone();
    const steps = Math.round(len / STEP);
    for (let s = 0; s < steps && total + P.length < MAX_POINTS; s++) {
      // wander a little in the surface plane
      const side = new THREE.Vector3().crossVectors(n, dir).normalize();
      dir.addScaledVector(side, (R() - 0.5) * o.wild * 0.8).normalize();
      const next = pos.clone().addScaledVector(dir, STEP);
      let hit = project(next, n);
      let turned: THREE.Vector3 | null = null;
      if (!hit) {
        // over an edge: turn down around it (a tube, a box's corner) and stay on the surface (owner, 2026-12-10:
        // "strictly on the surface", no hanging strands)
        for (const deg of [45, 90, 135]) {
          const a = (deg * Math.PI) / 180;
          const d2 = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(n, -Math.sin(a)).normalize();
          const n2 = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(dir, Math.sin(a)).normalize();
          hit = project(pos.clone().addScaledVector(d2, STEP), n2);
          if (hit) { turned = d2; break; }
        }
      }
      if (!hit) break; // nothing to hold on to: the branch ends here
      if (turned) dir.copy(turned);
      pos = hit.p.clone().addScaledVector(hit.n, LIFT);
      n = hit.n.clone();
      dir.addScaledVector(n, -dir.dot(n)).normalize(); // keep moving along the surface
      if (!Number.isFinite(dir.x)) break;
      P.push(pos.clone());
      N.push(n.clone());
      B.push(Math.min(0.9, B[B.length - 1] + STEP * rate * 1.2));
    }
    if (P.length < 3) return null;
    addPath(P, N, B, depth);
    return { P, N, B };
  };

  const mainBorn: number[] = [0];
  for (let i = 1; i < mainP.length; i++) mainBorn.push(mainBorn[i - 1] + mainP[i].distanceTo(mainP[i - 1]) * rate);
  addPath(mainP, mainN, mainBorn, 0);

  // Branches from the main stem, to alternating sides at 45 – 80° off it; each may fork once.
  const branch = (P: THREE.Vector3[], N: THREE.Vector3[], B: number[], density: number, len: number, depth: number) => {
    if (density <= 0) return;
    let side = R() < 0.5 ? 1 : -1, arc = 0, next = (1 / density) * (0.5 + R());
    for (let i = 1; i < P.length - 1; i++) {
      arc += P[i].distanceTo(P[i - 1]);
      if (arc < next) continue;
      next = arc + (1 / density) * (0.6 + 0.8 * R());
      const t = P[i + 1].clone().sub(P[i - 1]).normalize();
      const out = new THREE.Vector3().crossVectors(N[i], t).normalize().multiplyScalar(side);
      side = -side;
      const a = (45 + 35 * R()) * (Math.PI / 180);
      const dir = t.clone().multiplyScalar(Math.cos(a)).addScaledVector(out, Math.sin(a)).normalize();
      const b = creep(P[i], N[i], dir, len * (0.5 + R()), B[i], depth);
      if (b && depth < 2 && R() < 0.5) branch(b.P, b.N, b.B, density * 1.2, len * 0.45, depth + 1);
    }
  };
  branch(mainP, mainN, mainBorn, o.branches, o.length, 1);
  return { paths, leaves, flowers };
}
