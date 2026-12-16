// Remains 残骸 (owner, 2026-12-13: what withers during Grow is left lying on the ground). A withered plant stops being a
// plant (it takes no place in the garden's count) and its own leaves, seed leaves, petals and stalk drop from where they
// grew to the ground round its foot, dried and curled (garden/remains.ts). They stay until Clean takes them away; only a few
// (rotsAway, 15 %) rot into the soil over ROT_DAYS (owner, 2026-12-15).
// All pieces of the garden are one BatchedMesh (one material, every plant kind's own shapes), placed again only when the
// day, the plants or the ground change.
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { careVigor, drawnSize, endOf, GROUND_HALF, isLitter, ROT_DAYS, rotsAway, sproutAge, timingOf, useGarden, type GardenPlant } from "./gardenStore";
import type { PlantSpec } from "../plant/spec";
import { shapesOf } from "../plant/spec";
import { disposeLayout, layoutPlant, type Placement } from "../plant/layout";
import { cotyledonSize, makeGrower } from "../plant/growth";
import { groundAt } from "./envField";
import { useGroundKey } from "./terrain";
import { glowTexture } from "./brushGlow";
import { HASH, NOISE } from "../scene/glsl";
import { CURLS, dryLeaf, dryPetal, drySeedLeaf, dryStalk, STALK_THICK } from "./remains";

/** Most pieces drawn: the newest remains first (about 1 000 plants' worth). */
const MAX_PIECES = 8000; // was 1600: past it the oldest remains vanished (owner, 2026-12-15: only Clean takes them)
/** Most leaves / petals / stalks one plant leaves: a big tree would cover the bed. */
const MOST = { leaf: 12, petal: 12, stalk: 4 };

type Shape = "leaf" | "petal" | "seedLeaf" | `stalk${number}`;
interface Piece {
  shape: Shape;
  curl: number;
  size: number;
  from: THREE.Vector3; // where it grew, from the plant's foot (m)
  x: number; // where it lands (garden space)
  z: number;
  yaw: number;
  over: boolean; // lies face down
  tip: number; // leans on something: a little off the ground's slope (radians)
  delay: number; // 0 – 1: the highest let go first
  color: THREE.Color;
}

const hash = (id: number, k: number) => Math.abs(Math.sin(id * 12.9898 + k * 78.233) * 43758.5453) % 1;
const STRAW = new THREE.Color("#c2a063"), BROWN = new THREE.Color("#7d5636"), PALE = new THREE.Color("#cdb892"), STEM = new THREE.Color("#9a7b50");
const ROTTEN = new THREE.Color("#6f6556");
/** A part's own colour, dried: some straw, some brown, a little of what it was still showing. */
function driedColor(own: string, dry: THREE.Color, keep: number, light: number): THREE.Color {
  return new THREE.Color(own).lerp(dry, 1 - keep).offsetHSL(0, 0, light);
}

/** The way a stalk lies, turned as little as needed so that it stays on the bed (nothing hangs in the air); a broken stalk
 *  bends off to a side (remains.ts dryStalk), so there is room on both. */
function inBed(a: number, x: number, z: number, length: number): number {
  const R = GROUND_HALF - 0.03, on = (b: number) => [-0.7, -0.35, 0, 0.35, 0.7].every((t) => Math.abs(x + Math.cos(b + t) * length) < R && Math.abs(z + Math.sin(b + t) * length) < R);
  for (let k = 0; k <= 16; k++) for (const b of [a + k * 0.2, a - k * 0.2]) if (on(b)) return b;
  return Math.atan2(-z, -x);
}
/** What one withered plant leaves: read off the plant as it stood on its last green day, so a seedling leaves a thin
 *  stalk and its few leaves, a grown plant its own leaves and petals. The same every time (from its id). */
function piecesOf(s: Pick<ReturnType<typeof useGarden.getState>, "kinds" | "env">, p: GardenPlant, kind: PlantSpec): Piece[] {
  const h = (k: number) => hash(p.id, k);
  const t = timingOf(s, p), shapes = shapesOf(kind), parts = kind.parts;
  // before Grow a plant is shown as its sprout, whatever its days (GardenView useShownDay)
  const life = p.pulled !== undefined ? Math.min(t.life, Math.max(p.fate ? 0 : sproutAge(t), p.pulled - p.sowDay)) : Math.min(p.cut ?? t.life, t.life);
  const l = layoutPlant(shapes, makeGrower({ ...t, life: life + 1, hold: true }, life, parts.stem.shape.length));
  const size = drawnSize(p, kind) * careVigor(p.cq ?? 0.5).size;
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot);
  const at = (v: THREE.Vector3) => v.clone().multiplyScalar(size).applyQuaternion(turn);
  const out: Piece[] = [];
  let fall = h(1) * Math.PI * 2; // the way the stalk went over
  let tall = 0.02;
  // stalks: the longest first, the main one from the foot
  const tubes = l.stemTubes.map((tube) => ({ tube, length: tube.curve.getLength() * size })).filter((q) => q.length > 0.012);
  if (tubes.length) fall = inBed(fall, p.x, p.z, tubes[0].length);
  const main = tubes.slice(0, 1), rest = tubes.slice(1).sort((a, b) => b.length - a.length);
  [...main, ...rest].slice(0, MOST.stalk).forEach(({ tube, length }, i) => {
    const end = at(tube.curve.getPointAt(1)), foot = at(tube.curve.getPointAt(0));
    tall = Math.max(tall, end.y);
    // shrivelled to two thirds, never thinner than can be seen
    const r = Math.max((tube.radius ? tube.radius(0.2) : tube.r0) * size * 0.65, 0.0016);
    const th = STALK_THICK.reduce((b, v, k) => (Math.abs(Math.log(v * length / r)) < Math.abs(Math.log(STALK_THICK[b] * length / r)) ? k : b), 0);
    const off = i ? Math.min(0.3, foot.y) * (0.4 + 0.6 * h(i + 20)) : 0;
    const a = i ? inBed(fall + (h(i + 10) - 0.5) * 3, p.x + Math.cos(fall) * off, p.z + Math.sin(fall) * off, length) : fall;
    out.push({ shape: `stalk${th}`, curl: Math.floor(h(i + 30) * CURLS), size: length * 0.92, from: foot, x: p.x + Math.cos(fall) * off, z: p.z + Math.sin(fall) * off,
      yaw: -a, over: false, tip: 0, delay: 0.5, color: driedColor(parts.stem.shape.color, STEM, 0.22, (h(i + 40) - 0.5) * 0.08) });
  });
  const reach = 0.02 + Math.min(0.35, tall * 0.35);
  const drop = (q: Placement, i: number, shape: Shape, length: number, color: THREE.Color) => {
    const from = at(q.position), k = 100 + i * 9 + (shape === "petal" ? 500 : 0);
    // the stalk took most of them down with it; the others let go on the way
    const along = h(k) < 0.6, a = h(k + 1) * Math.PI * 2, r = reach * Math.sqrt(h(k + 2)) * (along ? 0.35 : 1);
    const d = along ? Math.min(from.y, tall) * 0.9 : 0;
    const x = p.x + (along ? Math.cos(fall) * d : from.x * 0.7) + Math.cos(a) * r, z = p.z + (along ? Math.sin(fall) * d : from.z * 0.7) + Math.sin(a) * r;
    out.push({ shape, curl: Math.floor(h(k + 3) * CURLS), size: length * (0.78 + 0.14 * h(k + 4)), from, x, z,
      yaw: h(k + 5) * Math.PI * 2, over: h(k + 6) < 0.35, tip: (h(k + 7) - 0.5) * 0.35, delay: 1 - Math.min(1, from.y / tall), color });
  };
  const some = <T,>(list: T[], most: number) => (list.length <= most ? list : Array.from({ length: most }, (_, i) => list[Math.floor((i * list.length) / most)]));
  some(l.leaves.filter((q) => q.scale > 0.04), MOST.leaf).forEach((q, i) => {
    const brown = h(i + 60);
    drop(q, i, "leaf", parts.leaves.shape.size * q.scale * size, driedColor(parts.leaves.shape.color, STRAW.clone().lerp(BROWN, brown), 0.2 * (1 - brown), (h(i + 80) - 0.5) * 0.1));
  });
  l.cotyledons.filter((q) => q.scale > 0.04).forEach((q, i) =>
    drop(q, i + 40, "seedLeaf", cotyledonSize(parts.stem.shape.length) * q.scale * size, driedColor(parts.leaves.shape.color, STRAW, 0.25, 0.02)));
  const blooms = l.flowers.filter((q) => q.scale > 0.2 && q.openness > 0.2);
  if (blooms.length && parts.petals.shape.count > 0)
    for (let i = 0; i < MOST.petal; i++) {
      const q = blooms[i % blooms.length];
      drop(q, i, "petal", parts.petals.shape.size * q.scale * size, driedColor(parts.petals.shape.color, PALE, 0.5, (h(i + 90) - 0.5) * 0.08));
    }
  disposeLayout(l);
  return out;
}

/** Dried tissue: veins that stand out, blotches, brown margins and small holes, by each piece's own place. */
function dryMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aDry;\nvarying vec4 vDry;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvDry = vec4(uv, aDry, fract(dot(batchingMatrix[3].xz, vec2(12.9898, 78.233)) * 7.13));");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec4 vDry;\n${HASH}\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        {
          float seed = vDry.w * 41.0, v = vDry.x, w = abs(vDry.y);
          float n = noise3(vec3(v * 5.0, vDry.y * 2.2, seed)), f = noise3(vec3(v * 19.0, vDry.y * 8.0, seed + 5.0));
          if (vDry.z < 0.5) {
            // stalk: long fibres, darker toward the torn ends
            float fib = noise3(vec3(v * 6.0, vDry.y * 13.0, seed));
            diffuseColor.rgb *= 0.72 + 0.5 * fib;
            diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.07, min(v, 1.0 - v)));
          } else {
            // eaten and crumbled: small holes and a ragged margin, more on some than others
            float eaten = fract(seed * 3.7);
            float hole = smoothstep(0.1, 0.3, v) * (0.35 + 0.65 * eaten);
            float gone = max(f * 0.62 + n * 0.5 - (1.02 - 0.2 * hole), (w - (1.0 - 0.3 * hole * smoothstep(0.5, 0.85, f))) * 0.5);
            if (gone > 0.0) discard;
            float leaf = step(vDry.z, 1.5);
            // midrib and side veins, paler than the shrunken skin between them
            float rib = 1.0 - smoothstep(0.02, 0.07, w);
            float vein = smoothstep(0.82, 0.97, cos((v * 9.0 - w * 1.6) * 6.2832) * 0.5 + 0.5) * (1.0 - 0.5 * w);
            diffuseColor.rgb *= 0.74 + 0.42 * n + 0.14 * f;
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.35 + 0.02, max(rib, vein * 0.55) * mix(0.35, 1.0, leaf));
            // browned from the margin and tip inward, and round every hole
            float edge = smoothstep(0.55, 1.05, w + 0.35 * n + 0.25 * smoothstep(0.6, 1.0, v));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.56, 0.45, 0.36), edge * mix(0.55, 0.85, leaf));
            diffuseColor.rgb *= mix(1.0, 0.5, smoothstep(-0.06, 0.0, gone));
            // the few spots that went almost black
            diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(0.8, 0.86, noise3(vec3(v * 13.0, vDry.y * 5.0, seed + 9.0))) * leaf);
            if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.333))) * 1.25, 0.3); // the dull underside
          }
        }`);
  };
  m.customProgramCacheKey = () => "remains";
  return m;
}

/** Each kind's dried leaves and petals, made once (as its shapes don't change). */
const DRIED = new WeakMap<PlantSpec, Map<string, THREE.BufferGeometry>>();
const SHARED = new Map<string, THREE.BufferGeometry>();
function shapeOf(kind: PlantSpec, shape: Shape, curl: number): { key: string; geo: THREE.BufferGeometry } {
  const own = shape === "leaf" || shape === "petal";
  let map = own ? DRIED.get(kind) : SHARED;
  if (!map) DRIED.set(kind, (map = new Map()));
  const k = `${shape}${curl}`;
  let geo = map.get(k);
  if (!geo) {
    geo = shape === "leaf" ? dryLeaf(kind.parts.leaves.shape, curl) : shape === "petal" ? dryPetal(kind.parts.petals.shape, curl)
      : shape === "seedLeaf" ? drySeedLeaf(curl) : dryStalk(STALK_THICK[Number(shape.slice(5))], curl);
    map.set(k, geo);
  }
  return { key: k, geo };
}

const smooth = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const UP = new THREE.Vector3(0, 1, 0);

/** Lays every piece down for the garden as it is now. */
class Remains {
  readonly group = new THREE.Group();
  private mat = dryMaterial();
  private mesh: THREE.BatchedMesh | null = null;
  private shade: THREE.InstancedMesh | null = null;
  private disc = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  private shadeMat = new THREE.MeshBasicMaterial({ color: "#2a2018", map: glowTexture(), transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false });
  private ids = new Map<THREE.BufferGeometry, number>();
  private made = new Map<number, { key: string; pieces: Piece[] }>();

  update(s: ReturnType<typeof useGarden.getState>) {
    const list: { p: GardenPlant; kind: PlantSpec; end: number; fall: number }[] = [];
    for (const p of s.plants) {
      const kind = s.kinds[p.kind];
      if (!kind) continue; // every plant that ends leaves its remains (owner, 2026-12-15)
      // it lets go while the standing plant dissolves (growth.ts: the second half of its decline)
      const end = endOf(s, p), fall = timingOf(s, p).decline * 0.5;
      if (isLitter(s, p, s.day) || (p.cut !== undefined && p.pulled === undefined && s.day < end && s.day > end - fall)) list.push({ p, kind, end, fall });
    }
    list.sort((a, b) => b.end - a.end || b.p.id - a.p.id);
    const all: { q: Piece; geo: THREE.BufferGeometry; l: (typeof list)[number] }[] = [];
    const used = new Set<THREE.BufferGeometry>(), alive = new Set<number>();
    for (const l of list) {
      if (all.length >= MAX_PIECES) break;
      const key = `${l.p.kind},${l.p.cut},${l.p.pulled},${l.p.x},${l.p.z},${l.p.scale},${l.p.cq}`;
      let m = this.made.get(l.p.id);
      if (!m || m.key !== key) this.made.set(l.p.id, (m = { key, pieces: piecesOf(s, l.p, l.kind) }));
      alive.add(l.p.id);
      for (const q of m.pieces) { const { geo } = shapeOf(l.kind, q.shape, q.curl); used.add(geo); all.push({ q, geo, l }); }
    }
    for (const id of this.made.keys()) if (!alive.has(id)) this.made.delete(id);
    this.fit(all.length, used);
    const mesh = this.mesh;
    if (!mesh) return;
    const m = new THREE.Matrix4(), pos = new THREE.Vector3(), rest = new THREE.Quaternion(), rot = new THREE.Quaternion(), sc = new THREE.Vector3(), n = new THREE.Vector3(), col = new THREE.Color(), air = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < mesh.maxInstanceCount; i++) {
      const it = all[i];
      mesh.setVisibleAt(i, !!it);
      if (!it) continue;
      const { q, l: { end, fall, p } } = it;
      mesh.setGeometryIdAt(i, this.ids.get(it.geo)!);
      const R = GROUND_HALF - 0.02, x = Math.max(-R, Math.min(R, q.x)), z = Math.max(-R, Math.min(R, q.z));
      // pulled with Thin: time stands still then, so it lies there at once
      const t = p.pulled !== undefined ? 1 : Math.max(0, Math.min(1, ((s.day - (end - fall)) / fall - 0.45 * q.delay) / 0.55));
      const rot01 = rotsAway(p) ? Math.max(0, Math.min(1, (s.day - end) / ROT_DAYS)) : 0; // only the few that rot
      const gone = 1 - smooth((rot01 - 0.4) / 0.6);
      // at rest: flat on the slope it lies on, turned its own way
      const d = 0.03;
      n.set(groundAt(x - d, z) - groundAt(x + d, z), 2 * d, groundAt(x, z - d) - groundAt(x, z + d)).normalize();
      rest.setFromUnitVectors(UP, n).multiply(rot.setFromAxisAngle(UP, q.yaw)).multiply(rot.setFromEuler(e.set(q.tip + (q.over ? Math.PI : 0), 0, 0)));
      const flat = Math.max(0.35, 1 - 0.6 * rot01);
      sc.set(q.size, q.size * flat, q.size).multiplyScalar(gone * smooth(t * 5));
      const ground = groundAt(x, z) + 0.0012 + (q.over ? it.geo.boundingBox!.max.y * Math.abs(sc.y) : 0) + Math.abs(Math.sin(q.tip)) * q.size * 0.12;
      // on the way: slow to let go, then down, swinging from side to side and turning over
      const down = t * t * (1.6 - 0.6 * t), swing = Math.sin(t * Math.PI * 3 + q.yaw) * (1 - t) * t * 0.5, stalk = q.shape.startsWith("stalk");
      pos.set(p.x + q.from.x, 0, p.z + q.from.z).lerp(n.set(x, 0, z), smooth(t));
      if (!stalk) { pos.x += Math.cos(q.yaw) * swing * 0.25; pos.z += Math.sin(q.yaw) * swing * 0.25; }
      pos.y = ground + (stalk ? 0 : Math.max(0, q.from.y) * (1 - down));
      // the stalk goes over from standing; a leaf flutters
      air.setFromEuler(stalk ? e.set(0, 0, (1 - smooth(t)) * 1.45) : e.set(swing * 2.4, 0, swing * 3));
      mesh.setMatrixAt(i, m.compose(pos, rot.copy(rest).multiply(air), sc));
      mesh.setColorAt(i, col.copy(q.color).lerp(ROTTEN, Math.min(0.8, rot01)));
      // the soft shade where it touches the ground: the sun's shadow map is too coarse for things this low
      const b = it.geo.boundingBox!, w = (b.max.z - b.min.z) * q.size, long = (b.max.x - b.min.x) * q.size;
      const mid = it.geo.userData.mid as [number, number];
      n.set(mid[0] * q.size, 0, mid[1] * q.size * (q.over ? -1 : 1)).applyQuaternion(rot.setFromAxisAngle(UP, q.yaw));
      pos.set(x + n.x, 0, z + n.z);
      pos.y = groundAt(pos.x, pos.z) + 0.0015;
      const near = smooth((t - 0.7) / 0.3) * gone;
      sc.set(long * 1.3 + 0.006, 1, w * (stalk ? 0.45 : 1.4) + 0.006).multiplyScalar(Math.max(1e-4, near));
      this.shade!.setMatrixAt(i, m.compose(pos, rest.setFromAxisAngle(UP, q.yaw), sc));
    }
    this.shade!.count = all.length;
    this.shade!.instanceMatrix.needsUpdate = true;
  }

  /** Plants with a piece lying within `r` of (x, z): its leaves can lie well away from its foot. */
  under(x: number, z: number, r: number): number[] {
    const ids: number[] = [];
    for (const [id, { pieces }] of this.made) {
      const hit = pieces.some((q) => [0, 0.5, 1].some((t) => Math.hypot(q.x + Math.cos(q.yaw) * q.size * t - x, q.z - Math.sin(q.yaw) * q.size * t - z) <= r));
      if (hit) ids.push(id);
    }
    return ids;
  }

  /** Room for `count` pieces of the shapes in use; made again only when one is missing. */
  private fit(count: number, used: Set<THREE.BufferGeometry>) {
    this.group.visible = count > 0;
    if (!count) return;
    if (this.mesh && this.mesh.maxInstanceCount >= count && [...used].every((g) => this.ids.has(g))) return;
    const shapes = new Set([...this.ids.keys(), ...used]);
    if (this.mesh) { this.group.remove(this.mesh, this.shade!); this.mesh.dispose(); this.shade!.dispose(); }
    let verts = 0, idx = 0;
    for (const g of shapes) { verts += g.getAttribute("position").count; idx += g.index!.count; }
    const cap = Math.max(64, 2 ** Math.ceil(Math.log2(count)));
    const mesh = new THREE.BatchedMesh(cap, verts, idx, this.mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.perObjectFrustumCulled = false; // a garden is nearly always in view whole
    mesh.sortObjects = false;
    mesh.raycast = () => {}; // the brushes paint through it
    this.ids.clear();
    let first = 0;
    for (const g of shapes) { g.computeBoundingBox(); this.ids.set(g, (first = mesh.addGeometry(g))); }
    for (let i = 0; i < cap; i++) mesh.addInstance(first);
    this.mesh = mesh;
    this.shade = new THREE.InstancedMesh(this.disc, this.shadeMat, cap);
    this.shade.frustumCulled = false;
    this.shade.renderOrder = 1;
    this.shade.raycast = () => {};
    this.group.add(mesh, this.shade);
  }

  dispose() { this.mesh?.dispose(); this.shade?.dispose(); this.mat.dispose(); this.disc.dispose(); this.shadeMat.dispose(); }
}

let shown: Remains | null = null;
/** Plants whose remains lie under the Clean brush. */
export const remainsUnder = (x: number, z: number, r: number): number[] => shown?.under(x, z, r) ?? [];

export default function Litter() {
  const remains = useMemo(() => new Remains(), []);
  useLayoutEffect(() => {
    shown = remains;
    return () => { if (shown === remains) shown = null; remains.dispose(); };
  }, [remains]);
  const groundKey = useGroundKey(); // they lie on a mound too
  const last = useRef<unknown[]>([]);
  useFrame(() => {
    const s = useGarden.getState(), now = [s.plants, s.kinds, s.env, s.day, groundKey];
    if (now.every((v, i) => v === last.current[i])) return;
    last.current = now;
    remains.update(s);
  });
  return <primitive object={remains.group} />;
}
