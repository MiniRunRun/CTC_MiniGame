// Scholar's rock 假山 / 太湖石 (owner, 2026-12-14: "a rock the player can draw, like these, with as little memory as
// possible"): the drawn line becomes a stone eaten through by water. A body of uneven width along the line, with lumps
// that jut out, is hollowed by round scoops; where two scoops meet a sharp ridge stays, where they reach through there
// is a hole. A thin core along the line is never eaten, so the stone holds together.
// Memory: what is saved is the line and a seed. The mesh is one skin (surface nets: every point is shared by its faces)
// of at most MOST triangles whatever its size, its normals and shading in bytes: 20 bytes a point.
import * as THREE from "three";

const MOST = 9000; // triangles
/** Scholar's rocks in one garden, at most. */
export const MOST_SCHOLARS = 12;

const hash = (a: number, b: number, c: number, d: number) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177) ^ Math.imul(d, 974634533);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise along one line, 0 – 1. */
const wave = (x: number, seed: number) => {
  const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f);
  return hash(i, 7, 1, seed) * (1 - t) + hash(i + 1, 7, 1, seed) * t;
};
const smin = (a: number, b: number, k: number) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - (h * h * k) / 4; };
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);

/** Balls in the cells of a loose grid: how deep a point is in the nearest ones. `tall`: cells higher than wide. */
function scoops(H: number, tall: number, chance: number, small: number, large: number, seed: number) {
  const known = new Map<number, Float64Array>();
  const at = (i: number, j: number, k: number) => {
    const key = (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
    let b = known.get(key);
    if (!b) known.set(key, (b = new Float64Array([(i + 0.15 + 0.7 * hash(i, j, k, seed)) * H, (j + 0.15 + 0.7 * hash(i, j, k, seed + 1)) * H * tall, (k + 0.15 + 0.7 * hash(i, j, k, seed + 2)) * H,
      hash(i, j, k, seed + 3) < chance ? (small + (large - small) * hash(i, j, k, seed + 4)) * H : -H])));
    return b;
  };
  return (x: number, y: number, z: number) => {
    const ci = Math.floor(x / H - 0.5), cj = Math.floor(y / (H * tall) - 0.5), ck = Math.floor(z / H - 0.5);
    let deep = -H;
    for (let i = ci; i < ci + 2; i++) for (let j = cj; j < cj + 2; j++) for (let k = ck; k < ck + 2; k++) {
      const b = at(i, j, k);
      if (b[3] > 0) deep = Math.max(deep, b[3] - Math.hypot(x - b[0], (y - b[1]) / tall, z - b[2]));
    }
    return deep;
  };
}

/** A new stone along `path` (x, y, z …), about `r` thick to each side. `rough`: coarser, for while it is being drawn. */
export function buildScholar(path: number[], r: number, seed: number, rough = false): THREE.BufferGeometry {
  // everything is measured from where the line starts, so a stone doesn't change while its line grows
  const X = path[0], Y = path[1], Z = path[2], pts: THREE.Vector3[] = [];
  for (let i = 0; i + 2 < path.length; i += 3) pts.push(new THREE.Vector3(path[i] - X, path[i + 1] - Y, path[i + 2] - Z));
  if (pts.length < 2) pts.push(pts[0].clone().add(new THREE.Vector3(0, r, 0)));
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal"), len = curve.getLength(), n = Math.max(2, Math.min(60, Math.ceil(len / (r * 0.6))));
  const line = curve.getSpacedPoints(n), foot = Math.min(...line.map((p) => p.y)) > -r * 0.5;
  // balls the body is made of: along the line, uneven, and lumps beside it; then the core
  const ball: number[] = [], core: number[] = [];
  line.forEach((p, i) => {
    const s = (i * len) / n / r, w = (0.55 + 0.75 * wave(s * 0.5, seed)) * (i === 0 && foot ? 1.2 : 1);
    ball.push(p.x + (wave(s * 0.5, seed + 1) - 0.5) * r * 0.8, p.y, p.z + (wave(s * 0.5, seed + 2) - 0.5) * r * 0.8, r * w);
    const a = hash(i, 3, 0, seed) * Math.PI * 2, o = r * (0.75 + 0.75 * hash(i, 4, 0, seed));
    if (hash(i, 5, 0, seed) < 0.75) ball.push(p.x + Math.cos(a) * o, p.y + (hash(i, 6, 0, seed) - 0.4) * r * 0.8, p.z + Math.sin(a) * o, r * (0.45 + 0.5 * hash(i, 8, 0, seed)));
    core.push(p.x + (wave(s * 0.8, seed + 3) - 0.5) * r * 0.9, p.y, p.z + (wave(s * 0.8, seed + 4) - 0.5) * r * 0.9, r * (i === 0 && foot ? 0.6 : 0.26));
  });
  const big = scoops(r * 1.15, 1.35, 0.85, 0.34, 0.62, seed + 10), pits = scoops(r * 0.46, 1.2, 0.8, 0.28, 0.56, seed + 20);
  const body = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (let i = 0; i < ball.length; i += 4) d = smin(d, Math.hypot(x - ball[i], (y - ball[i + 1]) * 0.85, z - ball[i + 2]) - ball[i + 3], r * 0.25);
    return d;
  };
  const bone = (x: number, y: number, z: number) => {
    let d = 1e9;
    for (let i = 0; i + 7 < core.length; i += 4) {
      const ax = core[i], ay = core[i + 1], az = core[i + 2], bx = core[i + 4] - ax, by = core[i + 5] - ay, bz = core[i + 6] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1)));
      d = Math.min(d, Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - core[i + 3] - (core[i + 7] - core[i + 3]) * t);
    }
    return d;
  };
  const solid = (x: number, y: number, z: number, b = body(x, y, z)) => {
    let d = smax(b, big(x, y, z), r * 0.09);
    d = smax(d, pits(x, y, z), r * 0.04);
    d = smin(d, bone(x, y, z), r * 0.12);
    return foot ? Math.max(d, -0.04 - y) : d; // flat just under the ground it stands on
  };

  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < ball.length; i += 4) for (let a = 0; a < 3; a++) { const e = ball[i + 3] * 1.3; lo[a] = Math.min(lo[a], ball[i + a] - e); hi[a] = Math.max(hi[a], ball[i + a] + e); }
  if (foot) lo[1] = Math.max(lo[1], -0.06);
  // as fine as its triangles allow; the faces go with the surface, so one look at the first try says by how much
  let cell = Math.max(r / 9, Math.sqrt((len + r) * r * 26 / (rough ? MOST / 4 : MOST)));
  for (let turn = 0; ; turn++) {
    const g = skin(cell, lo, hi, body, solid, r, seed), count = g.index.length / 3;
    if (count > (rough ? MOST / 2 : MOST) && turn < 2) { cell *= Math.sqrt(count / (rough ? MOST / 2 : MOST)) * 1.04; continue; }
    const out = new THREE.BufferGeometry();
    for (let i = 0; i < g.pos.length; i += 3) { g.pos[i] += X; g.pos[i + 1] += Y; g.pos[i + 2] += Z; }
    out.setAttribute("position", new THREE.BufferAttribute(g.pos, 3));
    out.setAttribute("normal", new THREE.BufferAttribute(g.nor, 4, true));
    out.setAttribute("color", new THREE.BufferAttribute(g.col, 4, true));
    out.setIndex(new THREE.BufferAttribute(g.index, 1));
    out.computeBoundingSphere();
    return out;
  }
}

type Field = (x: number, y: number, z: number, b?: number) => number;
/** Surface nets: one point in every cell the surface runs through, one face across every edge it cuts. */
function skin(cell: number, lo: number[], hi: number[], body: Field, solid: Field, r: number, seed: number) {
  const nx = Math.ceil((hi[0] - lo[0]) / cell) + 3, ny = Math.ceil((hi[1] - lo[1]) / cell) + 3, nz = Math.ceil((hi[2] - lo[2]) / cell) + 3, sy = nx, sz = nx * ny;
  const at = (a: number, i: number) => lo[a] + (i - 1) * cell, f = new Float32Array(sz * nz).fill(cell);
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const x = at(0, i), y = at(1, j), z = at(2, k), b = body(x, y, z);
    f[k * sz + j * sy + i] = b > cell * 2 + r * 0.1 ? b : solid(x, y, z, b);
  }
  // crumbs that hang in the air are left out: only the largest piece stays
  const part = new Int32Array(f.length), stack: number[] = [];
  let best = 0, most = 0, id = 0;
  for (let s = 0; s < f.length; s++) {
    if (f[s] >= 0 || part[s]) continue;
    part[s] = ++id; stack.push(s);
    let size = 0;
    while (stack.length) { const c = stack.pop()!; size++; for (const d of [1, -1, sy, -sy, sz, -sz]) if (f[c + d] < 0 && !part[c + d]) { part[c + d] = id; stack.push(c + d); } }
    if (size > most) { most = size; best = id; }
  }
  for (let s = 0; s < f.length; s++) if (part[s] && part[s] !== best) f[s] = cell * 0.5;
  const point = part.fill(-1), pos: number[] = [], index: number[] = [];
  const corner = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const s = k * sz + j * sy + i;
    let inside = 0;
    for (const c of corner) if (f[s + c] < 0) inside++;
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      const u = f[s + corner[a]], v = f[s + corner[b]];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      x += (a & 1) + ((b & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++;
    }
    point[s] = pos.length / 3;
    pos.push(at(0, i + x / m), at(1, j + y / m), at(2, k + z / m));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = k * sz + j * sy + i, a = f[s] < 0;
    for (const [d, u, v] of [[1, sy, sz], [sy, sz, 1], [sz, 1, sy]]) {
      if (a === f[s + d] < 0) continue;
      const p = point[s - u - v], q = point[s - v], t = point[s], w = point[s - u];
      if (a) index.push(p, q, t, p, t, w); else index.push(p, t, q, p, w, t);
    }
  }
  const count = pos.length / 3, P = new Float32Array(pos), nor = new Int8Array(count * 4), col = new Uint8Array(count * 4), e = cell * 0.5, cast = hash(1, 2, 3, seed) - 0.5;
  for (let i = 0; i < count; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const gx = solid(x + e, y, z) - solid(x - e, y, z), gy = solid(x, y + e, z) - solid(x, y - e, z), gz = solid(x, y, z + e) - solid(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nor.set([(gx / l) * 127, (gy / l) * 127, (gz / l) * 127, 0], i * 4);
    // the deeper inside the body a hollow reaches, the less light gets there
    const deep = Math.max(0, Math.min(1, -body(x, y, z) / (r * 0.75))), v = 250 * (1 - 0.82 * deep * (2 - deep));
    col.set([v * (1 + cast * 0.03), v, v * (1 - cast * 0.03), 255].map((c) => Math.min(255, c)), i * 4);
  }
  return { pos: P, nor, col, index: count < 65536 ? new Uint16Array(index) : new Uint32Array(index) };
}
