// Shape 形状 (prototype, owner 2026-12-09, docs/GROWTH_TOOL_RESEARCH.md idea 2): the player draws a volume out of
// spheres (the Shape brush), then grows it: one plant fills it by space colonization (colonize.ts, in a Web Worker).
//
// Drawing: each click on the ground puts a sphere (brush size) on it; a click on a sphere stacks a new one on its
// surface, so arches and hills can be built up. Growing: the skeleton is built once; every vertex carries the
// growth step its branch was born on (0 – 1), and the vertex shader shows the plant on the garden day: branches
// stretch out from their parent and thicken, leaves and flowers swell open after them. So the timeline can be
// dragged anywhere with no rebuild. Leaves and flowers use the seed's own leaf and petal shapes and colours.
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SHAPE_DAYS, useGarden, type GardenShape } from "./gardenStore";
import type { Blob, Skeleton } from "./colonize";
import { buildLeafGeometry } from "../plant/leaf";
import { buildPetalGeometry, petalPlacements } from "../plant/petal";
import { ringMatrix } from "../plant/assemble";
import { hash01 } from "../plant/growth";

// ── worker ──────────────────────────────────────────────────────────────────────────────────────────────────────
let worker: Worker | null = null;
let nextJob = 1;
const jobs = new Map<number, (r: { sk: Skeleton; ms: number }) => void>();
function grow(shape: GardenShape): Promise<{ sk: Skeleton; ms: number }> {
  worker ??= new Worker(new URL("./colonize.worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e) => {
    jobs.get(e.data.id)?.(e.data);
    jobs.delete(e.data.id);
  };
  const id = nextJob++;
  const first = shape.blobs[0];
  // Points and step from the volume: about 1 500 points per m³, 600 – 3 000; a 3 cm step.
  const vol = shape.blobs.reduce((a, b) => a + (4 / 3) * Math.PI * b.r ** 3, 0);
  const points = Math.round(Math.min(3000, Math.max(600, vol * 1500)));
  return new Promise((done) => {
    jobs.set(id, done);
    worker!.postMessage({ id, input: { blobs: shape.blobs, root: { x: first.x, z: first.z }, points, step: 0.03, seed: shape.seed } });
  });
}
/** Last colonization time and node count, for the test harness. */
export const shapeStats = { ms: 0, nodes: 0, bytes: 0 };

// ── growth shader ───────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Branch vertices: aCenter = the ring's point on the branch axis, aRoot = where the branch leaves its parent, aBorn.
 * A branch stretches from aRoot to its full length over a short window after its birth, then thickens.
 * Copies (leaves, flowers): aBorn per copy; the copy swells from nothing at its attach point.
 */
const W = 0.025;
function growPatch(m: THREE.Material, grow: { value: number }, kind: "branch" | "copy") {
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGrow = grow;
    const head = kind === "branch" ? "attribute vec3 aCenter;\nattribute vec3 aRoot;\nattribute float aBorn;\nuniform float uGrow;\n" : "attribute float aBorn;\nuniform float uGrow;\n";
    const body = kind === "branch"
      ? `float gT = clamp((uGrow - aBorn) / ${W.toFixed(3)}, 0.0, 1.0);
  float gR = gT * (0.3 + 0.7 * clamp((uGrow - aBorn) / 0.3, 0.0, 1.0));
  vec3 transformed = mix(aRoot, aCenter, gT) + (position - aCenter) * gR;`
      : `float gS = smoothstep(0.0, 0.08, uGrow - aBorn);
  vec3 transformed = position * gS;`;
    shader.vertexShader = head + shader.vertexShader.replace("#include <begin_vertex>", body);
  };
  m.customProgramCacheKey = () => `shape-${kind}`;
}

// ── geometry ────────────────────────────────────────────────────────────────────────────────────────────────────
const RADIAL = 5;
const UP = new THREE.Vector3(0, 1, 0);

function branchGeometry(sk: Skeleton): THREE.BufferGeometry {
  const segs = sk.count - 1;
  const nV = segs * 2 * RADIAL;
  const pos = new Float32Array(nV * 3), nor = new Float32Array(nV * 3), cen = new Float32Array(nV * 3), root = new Float32Array(nV * 3), born = new Float32Array(nV);
  const idx = new Uint32Array(segs * RADIAL * 6);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), w = new THREE.Vector3(), n = new THREE.Vector3();
  let v = 0, k = 0;
  for (let i = 1; i < sk.count; i++) {
    const p = sk.parent[i];
    a.fromArray(sk.xyz, p * 3);
    b.fromArray(sk.xyz, i * 3);
    d.subVectors(b, a).normalize();
    u.crossVectors(d, Math.abs(d.y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0)).normalize();
    w.crossVectors(d, u);
    const v0 = v;
    for (const [c, r] of [[a, sk.radius[p]], [b, sk.radius[i]]] as const) {
      for (let j = 0; j < RADIAL; j++) {
        const t = (j / RADIAL) * Math.PI * 2;
        n.copy(u).multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
        pos.set([c.x + n.x * r, c.y + n.y * r, c.z + n.z * r], v * 3);
        nor.set([n.x, n.y, n.z], v * 3);
        cen.set([c.x, c.y, c.z], v * 3);
        root.set([a.x, a.y, a.z], v * 3);
        born[v] = sk.born[i];
        v++;
      }
    }
    for (let j = 0; j < RADIAL; j++) {
      const j1 = (j + 1) % RADIAL;
      idx.set([v0 + j, v0 + RADIAL + j, v0 + j1, v0 + j1, v0 + RADIAL + j, v0 + RADIAL + j1], k);
      k += 6;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("aCenter", new THREE.BufferAttribute(cen, 3));
  g.setAttribute("aRoot", new THREE.BufferAttribute(root, 3));
  g.setAttribute("aBorn", new THREE.BufferAttribute(born, 1));
  g.setIndex(new THREE.BufferAttribute(v < 65536 ? new Uint16Array(idx) : idx, 1));
  g.computeBoundingSphere();
  return g;
}

/** One flower head: the seed's petals in their ring around +Y, and a small centre. */
function flowerGeometry(spec: GardenShape["spec"]): THREE.BufferGeometry {
  const ps = spec.parts.petals.shape;
  const inner = Math.max(0.004, Math.min(0.03, spec.parts.center.shape.size * 0.3));
  const parts: THREE.BufferGeometry[] = [];
  if (ps.count > 0) {
    const petal = buildPetalGeometry({ ...ps, detail: 0.5 });
    for (const r of petalPlacements(ps, inner, 1)) parts.push(petal.clone().applyMatrix4(ringMatrix(r)));
    petal.dispose();
  }
  const c = new THREE.SphereGeometry(inner, 10, 6).scale(1, 0.6, 1);
  const col = new THREE.Color(spec.parts.center.shape.color);
  c.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: c.attributes.position.count }, () => [col.r, col.g, col.b]).flat(), 3));
  parts.push(c);
  const keep = ["position", "normal", "color"];
  for (const p of parts) for (const n of Object.keys(p.attributes)) if (!keep.includes(n)) p.deleteAttribute(n);
  const out = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  return out;
}

/** Copy matrices: leaves on thin branches, flowers on some tips. */
function copies(sk: Skeleton, seed: number, leafSize: number, spec: GardenShape["spec"]) {
  const leaves: { m: THREE.Matrix4; born: number }[] = [];
  const flowers: { m: THREE.Matrix4; born: number }[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Quaternion();
  const thin = Math.max(...sk.radius) * 0.25;
  for (let i = 1; i < sk.count; i++) {
    const p = sk.parent[i];
    a.fromArray(sk.xyz, p * 3);
    b.fromArray(sk.xyz, i * 3);
    d.subVectors(b, a).normalize();
    const h = (k: number) => hash01(seed + i, k);
    if (sk.tip[i] && h(1) < 0.22) {
      // flower: faces along its branch, tipped up
      const dir = d.clone().lerp(UP, 0.5).normalize();
      q.setFromUnitVectors(UP, dir);
      const s = (0.45 + 0.25 * h(2)) * Math.min(1, 0.1 / Math.max(0.03, spec.parts.petals.shape.size));
      flowers.push({ m: new THREE.Matrix4().compose(b.clone(), q.clone(), new THREE.Vector3(s, s, s)), born: Math.min(0.98, sk.born[i] + 0.06) });
    } else if (sk.radius[i] < thin && h(3) < 0.6) {
      // leaf: its blade runs along +X; out to a random side at ~55° from the branch, face up-ish
      const az = h(4) * Math.PI * 2;
      side.set(Math.cos(az), 0, Math.sin(az)).addScaledVector(d, -side.dot(d)).normalize();
      const out = d.clone().multiplyScalar(0.55).add(side).normalize();
      const y = new THREE.Vector3().crossVectors(out, d).cross(out).normalize();
      if (y.y < 0) y.negate();
      const z = new THREE.Vector3().crossVectors(out, y);
      const s = (0.6 + 0.5 * h(5)) * Math.min(1, 0.12 / Math.max(0.02, leafSize));
      const m = new THREE.Matrix4().makeBasis(out, y, z).scale(new THREE.Vector3(s, s, s)).setPosition(b);
      leaves.push({ m, born: Math.min(0.98, sk.born[i] + 0.02) });
    }
  }
  return { leaves, flowers };
}

function instanced(geo: THREE.BufferGeometry, list: { m: THREE.Matrix4; born: number }[], mat: THREE.Material, depth: THREE.Material): THREE.InstancedMesh {
  const g = geo.clone();
  const born = new Float32Array(list.length);
  list.forEach((c, i) => (born[i] = c.born));
  g.setAttribute("aBorn", new THREE.InstancedBufferAttribute(born, 1));
  const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, list.length));
  mesh.count = list.length;
  list.forEach((c, i) => mesh.setMatrixAt(i, c.m));
  mesh.castShadow = true;
  mesh.customDepthMaterial = depth;
  mesh.frustumCulled = false;
  return mesh;
}

const bytesOf = (g: THREE.BufferGeometry) =>
  Object.values(g.attributes).reduce((a, at) => a + (at as THREE.BufferAttribute).array.byteLength, 0) + (g.index?.array.byteLength ?? 0);

// ── one grown shape ─────────────────────────────────────────────────────────────────────────────────────────────
function GrownShape({ shape }: { shape: GardenShape }) {
  const [sk, setSk] = useState<Skeleton | null>(null);
  useEffect(() => {
    let live = true;
    grow(shape).then((r) => {
      shapeStats.ms = r.ms;
      shapeStats.nodes = r.sk.count;
      if (live) setSk(r.sk);
    });
    return () => { live = false; };
  }, [shape]);
  const growU = useMemo(() => ({ value: 0 }), []);
  const built = useMemo(() => {
    if (!sk) return null;
    const spec = shape.spec;
    const depth = (kind: "branch" | "copy") => {
      const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      growPatch(m, growU, kind);
      return m;
    };
    const branchMat = new THREE.MeshStandardMaterial({ color: spec.parts.stem.shape.color, roughness: 0.8 });
    growPatch(branchMat, growU, "branch");
    const branch = new THREE.Mesh(branchGeometry(sk), branchMat);
    branch.castShadow = true;
    branch.customDepthMaterial = depth("branch");
    branch.frustumCulled = false;
    const bladeMat = () => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
      growPatch(m, growU, "copy");
      return m;
    };
    const ls = spec.parts.leaves.shape;
    const { leaves, flowers } = copies(sk, shape.seed, ls.size, spec);
    const leafGeo = buildLeafGeometry({ ...ls, shape: ls.shape === "compound" || ls.shape === "succulent" ? "oval" : ls.shape, detail: 0.5 });
    const flowerGeo = flowerGeometry(spec);
    const leafMesh = instanced(leafGeo, leaves, bladeMat(), depth("copy"));
    const flowerMesh = instanced(flowerGeo, flowers, bladeMat(), depth("copy"));
    leafGeo.dispose();
    flowerGeo.dispose();
    const group = new THREE.Group();
    group.add(branch, leafMesh, flowerMesh);
    shapeStats.bytes = bytesOf(branch.geometry) + bytesOf(leafMesh.geometry) + bytesOf(flowerMesh.geometry) + (leaves.length + flowers.length) * 64;
    return group;
  }, [sk, shape, growU]);
  useEffect(() => () => {
    built?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      m.customDepthMaterial?.dispose();
    });
  }, [built]);
  useFrame(() => {
    const day = useGarden.getState().day;
    growU.value = Math.max(0, (day - shape.sowDay) / SHAPE_DAYS);
  });
  return built ? <primitive object={built} /> : null;
}

// ── the volume being drawn ──────────────────────────────────────────────────────────────────────────────────────
const SPHERE = new THREE.SphereGeometry(1, 24, 16);
function Draft() {
  const draft = useGarden((s) => s.draft);
  const on = useGarden((s) => s.brush.mode === "shape");
  if (!on && !draft.length) return null;
  const stack = (e: ThreeEvent<PointerEvent>, b: Blob) => {
    if (!on || e.button !== 0) return;
    e.stopPropagation();
    const r = useGarden.getState().brush.radius * 0.5;
    const n = e.point.clone().sub(new THREE.Vector3(b.x, b.y, b.z)).normalize();
    const c = e.point.clone().addScaledVector(n, r * 0.5);
    useGarden.getState().addBlob({ x: c.x, y: Math.max(r * 0.3, c.y), z: c.z, r });
  };
  return (
    <group>
      {draft.map((b, i) => (
        <mesh key={i} geometry={SPHERE} position={[b.x, b.y, b.z]} scale={b.r} onPointerDown={(e) => stack(e, b)} renderOrder={8}>
          <meshStandardMaterial color="#2bff5e" transparent opacity={on ? 0.28 : 0.12} depthWrite={false} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** Grown shapes and the volume being drawn. */
export default function Shapes() {
  const shapes = useGarden((s) => s.shapes);
  return (
    <>
      {shapes.map((s) => <GrownShape key={s.id} shape={s} />)}
      <Draft />
    </>
  );
}
