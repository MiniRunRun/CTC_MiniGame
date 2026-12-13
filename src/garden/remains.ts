// What a withered plant is made of once it lies on the ground (owner, 2026-12-13: "no perfunctory geometry"): its own
// leaves and petals (the same outlines the living plant is drawn with), dried: margins rolled in, tip curled, face
// crinkled; and its stalk, shrivelled, kinked and torn. Pure geometry, in plant shapes; Litter.tsx lays them down.
// Every piece is 1 long, grows along +x from the origin and rests on y = 0, so it only needs scaling and turning.
//   uv = (base → tip, edge → edge −1 … 1), aDry = 0 stalk, 1 leaf, 2 petal (how the material ages it)
import * as THREE from "three";
import { buildLeafGeometry } from "../plant/leaf";
import { buildPetalGeometry } from "../plant/petal";
import { buildBlade } from "../plant/blade";
import type { LeafSpec, PetalSpec } from "../plant/spec";

/** Different curls of one leaf / petal, so no two beside each other look stamped. */
export const CURLS = 3;

const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** Smooth 2D value noise, −1 … 1. */
function noise(x: number, y: number, seed: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
  const s = (t: number) => t * t * (3 - 2 * t), h = (a: number, b: number) => rnd(a * 17.3 + b * 71.9 + seed * 5.7) * 2 - 1;
  const a = h(i, j) + (h(i + 1, j) - h(i, j)) * s(u), b = h(i, j + 1) + (h(i + 1, j + 1) - h(i, j + 1)) * s(u);
  return a + (b - a) * s(v);
}

/** Only what the material reads, so every piece fits in one BatchedMesh. */
function finish(pos: number[], uv: number[], dry: number, idx: number[]): THREE.BufferGeometry {
  let low = Infinity;
  for (let i = 1; i < pos.length; i += 3) low = Math.min(low, pos[i]);
  for (let i = 1; i < pos.length; i += 3) pos[i] -= low; // lying on the ground by its lowest point
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aDry", new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3).fill(dry), 1));
  g.setIndex(idx);
  // where most of it lies: its shade on the ground goes there (a kinked stalk is beside the middle of its box)
  let mx = 0, mz = 0;
  for (let i = 0; i < pos.length; i += 3) { mx += pos[i]; mz += pos[i + 2]; }
  g.userData.mid = [(mx * 3) / pos.length, (mz * 3) / pos.length];
  g.computeVertexNormals();
  return g;
}

/** Dries a flat blade: `roll` (radians at the margin), `curl` (radians at the tip), `crinkle` (share of its length). */
function dried(g: THREE.BufferGeometry, length: number, dry: number, seed: number, roll: number, curl: number, crinkle: number): THREE.BufferGeometry {
  const P = g.getAttribute("position"), A = g.getAttribute("aAcross"), V = g.getAttribute("aAlong");
  const n = P.count, pos: number[] = [], uv: number[] = [];
  let half = 1e-4;
  for (let i = 0; i < n; i++) half = Math.max(half, Math.abs(P.getZ(i)) / length);
  // one margin rolls in further than the other, and the roll comes and goes along the leaf
  const lop = 0.7 + 0.6 * rnd(seed + 1), twist = (rnd(seed + 2) - 0.5) * 1.1, side = (rnd(seed + 3) - 0.5) * 0.35;
  for (let i = 0; i < n; i++) {
    const x = P.getX(i) / length, z = P.getZ(i) / length, v = THREE.MathUtils.clamp(x, 0, 1);
    // across: the width wraps round a lengthwise axis (an arc of the same width, so nothing is stretched)
    const w = Math.abs(z) / half, sg = Math.sign(z);
    const a = roll * (sg > 0 ? lop : 2 - lop) * (0.45 + 0.55 * v) * (1 + 0.35 * noise(v * 4, sg, seed)) * w; // angle reached here
    const r = a > 1e-3 ? Math.abs(z) / a : 0;
    let y = a > 1e-3 ? r * (1 - Math.cos(a)) : 0;
    let zz = a > 1e-3 ? sg * r * Math.sin(a) : z;
    y += (P.getY(i) / length) * 0.35;
    // dried tissue shrinks between the veins: fine creases, deepest toward the margin
    const c = crinkle * (0.35 + 0.65 * w) * Math.min(1, v * 6);
    y += c * (noise(x * 9, z * 14, seed + 20) + 0.5 * noise(x * 21, z * 31, seed + 30));
    zz += c * 0.6 * noise(x * 13, z * 9, seed + 40);
    // along: nearly flat at the stalk, bending more and more to the tip, and turning about itself
    const t = twist * v * v, cy = y * Math.cos(t) - zz * Math.sin(t), cz = y * Math.sin(t) + zz * Math.cos(t);
    const b = curl * v * v, m = curl * v * v * 0.36; // angle here, and the mean angle so far along a v² bend
    pos.push(x * Math.cos(m) - cy * Math.sin(b), x * Math.sin(m) + cy * Math.cos(b), cz + side * v * v);
    uv.push(V ? V.getX(i) : v, A ? A.getX(i) * 2 - 1 : z / half);
  }
  const idx = g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i);
  g.dispose();
  return finish(pos, uv, dry, idx);
}

/** Fronds and compound leaves have dozens of leaflets: fewer rows each (they are a few pixels wide). */
const MANY = new Set<LeafSpec["shape"]>(["compound", "frond", "fern"]);
export function dryLeaf(spec: LeafSpec, curl: number): THREE.BufferGeometry {
  const many = MANY.has(spec.shape), thick = spec.shape === "succulent";
  const s = 100 + curl * 37;
  const g = buildLeafGeometry({ ...spec, detail: many ? 0.15 : thick ? 0.3 : 0.42 });
  return dried(g, spec.size, 1, s, (many ? 0.5 : thick ? 0.5 : 1.1) + 0.5 * rnd(s), [0.5, -0.9, 1.5][curl % 3] * (many ? 0.5 : 1), many ? 0.006 : thick ? 0.018 : 0.02);
}
export function dryPetal(spec: PetalSpec, curl: number): THREE.BufferGeometry {
  const s = 300 + curl * 41;
  return dried(buildPetalGeometry({ ...spec, detail: 0.35 }), spec.size, 2, s, 1.3 + 0.6 * rnd(s), [1.2, -1.1, 2][curl % 3], 0.03);
}
/** A seed leaf: a small oval, on a short stalk. */
export function drySeedLeaf(curl: number): THREE.BufferGeometry {
  const c = new THREE.Color(), s = 500 + curl * 29;
  const g = buildBlade({ length: 1, halfWidth: (v) => Math.max(0.025, 0.26 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.max(0, (v - 0.25) / 0.75))), 0.6)), rows: 14, cols: 6, baseColor: c, tipColor: c });
  return dried(g, 1, 1, s, 1.2, [0.8, -0.8, 1.6][curl % 3], 0.025);
}

/** Thickness (radius ÷ length) the stalks are made in; the nearest is used. */
export const STALK_THICK = [0.008, 0.016, 0.032, 0.07];
/** A dead stalk lying down: it kinks where it gave way, sags between, its skin has shrunk into ridges over the nodes,
 *  and its ends are torn. */
export function dryStalk(thick: number, curl: number): THREE.BufferGeometry {
  const rows = 26, around = 7, s = 700 + curl * 53 + Math.round(thick * 1000);
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const kink = 0.3 + 0.35 * rnd(s + 1), turn = (rnd(s + 2) < 0.5 ? -1 : 1) * (0.35 + 0.5 * rnd(s + 3)), bow = (rnd(s + 4) - 0.5) * 0.9;
  let x = 0, z = 0, y = 0;
  for (let i = 0; i <= rows; i++) {
    const v = i / rows;
    const a = bow * (v - 0.5) + turn * THREE.MathUtils.smoothstep(v, kink - 0.04, kink + 0.04);
    if (i) { x += Math.cos(a) / rows; z += Math.sin(a) / rows; }
    // it props itself up a little at the kink and lifts at the tip
    y = thick * 2.2 * Math.exp(-(((v - kink) / 0.12) ** 2)) + 0.05 * Math.max(0, v - 0.75) ** 2 * 16 * rnd(s + 5) + thick * 0.8 * noise(v * 6, 0, s);
    const node = Math.max(0, 1 - Math.abs(((v * 4.3 + rnd(s + 6)) % 1) - 0.5) * 9); // a swollen ring at each node
    const pinched = 1 - 0.45 * Math.exp(-(((v - kink) / 0.025) ** 2)); // folded flat where it broke
    for (let k = 0; k <= around; k++) {
      const t = (k / around) * Math.PI * 2, q = k % around;
      const ridge = 0.78 + 0.2 * Math.cos(t * 3 + v * 5 + s) + 0.16 * noise(v * 22, q, s + 9);
      const r = thick * (1 - 0.6 * v) * (ridge + 0.35 * node) * pinched;
      const torn = i === 0 || i === rows ? (rnd(s + q * 3 + i) - 0.5) * thick * 5 : 0; // ragged fibres at the ends
      pos.push(x + torn * Math.cos(a) - Math.sin(a) * Math.cos(t) * r, y + Math.sin(t) * r * 0.8, z + torn * Math.sin(a) + Math.cos(a) * Math.cos(t) * r);
      uv.push(v, (k / around) * 2 - 1);
      if (i < rows && k < around) { const b = i * (around + 1) + k, c = b + around + 1; idx.push(b, b + 1, c, c, b + 1, c + 1); }
    }
  }
  return finish(pos, uv, 0, idx);
}
