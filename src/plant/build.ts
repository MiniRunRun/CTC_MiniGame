// Build (构成, Form → Build): rebuilds any part's finished geometry out of pieces — the "copy to points" step of
// Blender Geometry Nodes / Houdini. One system for every part (petal, leaf, sepal, stem, bud, center, receptacle):
//
//   1. scatter points evenly over the part's surface (per triangle, by area)
//   2. bucket them into slots: a 3D grid with cells of (part length ÷ count); count 1 = one slot for the whole part
//   3. one piece per slot — at the slot's average surface point, lying on the surface and pointing along the
//      part ("follow"), or axis-aligned at the cell center ("grid"); size = slot × scale × (1, thickness, width),
//      with random variation and tilt
//   4. then either
//        pieces 拼块 → draw a primitive (cube, sphere, gem, cone, torus, capsule) per piece, or
//        fused 融合  → turn each piece into an ellipsoid and melt them together (fused.ts)
//   5. record per corner: the part's own color there ("color", used when Material → Color is "Part"), where it is
//      along the part ("aAlong", 0 base → 1 tip) and which piece it belongs to ("aPiece": the piece's random start,
//      position across the piece). The ramp itself is applied by the material (scene/partColor.ts).
//
// The old features are presets of this (spec.ts buildPreset): Abstract = count 1 fitted primitive,
// Blocks = many small cubes colored along the part, Cubes = few big tilted boxes with palette gradients.
// The result stays in the part's own space, so materials ("length" input) and animation work unchanged.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BuildSpec, Primitive } from "./spec";
import { ellipsoidPiece, melt, stalkPiece } from "./fused";
import { linkPieces, settle, type Link } from "./joints";

/** Which way the part's length runs: blades along +X, stems/buds/centers along +Y, fused flowers outward. */
export type BuildAxis = "x" | "y" | "radial";

export interface BuildInput {
  spec: BuildSpec;
  color: string; // the part's own color (fallback when the geometry has no vertex colors; along/facing start)
  axis: BuildAxis;
  /** Finer faces on cubes, so a gradient across one piece shows (Material → Color = Piece). */
  fine: boolean;
  /** Pieces only: one shared primitive drawn once per piece (InstancedBufferGeometry) instead of a merged copy per
   *  piece. Needs the material patch in scene/pieceInstances.ts. */
  instanced?: boolean;
  /** An organ (leaf, petal, fruit, …): its pieces are linked to each other and to its base where they don't meet, so
   *  none hangs in the air (plant/joints.ts). Not for the stem, which has a core instead. */
  linked?: boolean;
}

/** Small deterministic random numbers, so the same settings always give the same pieces. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}

const alongFn = (axis: BuildAxis) => (p: THREE.Vector3) =>
  axis === "x" ? p.x : axis === "y" ? p.y : Math.hypot(p.x, p.z);

// ---------------------------------------------------------------------------------------------------------------
// Steps 1–3: where the pieces go

interface Slot {
  p: THREE.Vector3; // sum of sample points
  n: THREE.Vector3; // sum of normals (aligned so both faces of a thin blade add up)
  c: THREE.Color; // sum of the part's colors there
  count: number;
  key: string; // grid cell "ix,iy,iz"
  on: THREE.Vector3[]; // some of the sample points, evenly thinned (joints.ts settle)
  every: number; // one of this many is kept
  seen: number;
}

interface Piece {
  center: THREE.Vector3;
  quat: THREE.Quaternion;
  dims: THREE.Vector3; // full size along the piece's own X (length), Y (thickness), Z (width)
  color: THREE.Color; // the part's own color at this piece
  start: number; // piece palette: where in the palette this piece starts
  dir: THREE.Vector3; // piece palette: gradient direction in the piece's own space
}

function sampleSlots(source: THREE.BufferGeometry, cell: number, single: boolean, fallback: THREE.Color): Slot[] {
  const g = source.index ? source.toNonIndexed() : source;
  const pos = g.getAttribute("position");
  const nrm = g.getAttribute("normal");
  const colA = g.getAttribute("color");
  const slots = new Map<string, Slot>();
  const rand = rng(12345);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const na = new THREE.Vector3(), nb = new THREE.Vector3(), nc = new THREE.Vector3();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3();
  const col = new THREE.Color();
  const spacing = Math.min(cell, 1) * 0.5; // a few samples per slot so none along the surface is missed
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    if (nrm) {
      na.fromBufferAttribute(nrm, i);
      nb.fromBufferAttribute(nrm, i + 1);
      nc.fromBufferAttribute(nrm, i + 2);
    }
    if (colA) col.fromBufferAttribute(colA, i);
    else col.copy(fallback);
    const area = e1.subVectors(b, a).cross(e2.subVectors(c, a)).length() / 2;
    const samples = single ? 1 : Math.min(400, Math.ceil(area / (spacing * spacing)) + 1);
    for (let k = 0; k < samples; k++) {
      // Random point in the triangle (k = 0 is its center, so even tiny triangles count).
      let u = k === 0 ? 1 / 3 : rand(), w = k === 0 ? 1 / 3 : rand();
      if (u + w > 1) { u = 1 - u; w = 1 - w; }
      p.copy(a).multiplyScalar(1 - u - w).addScaledVector(b, u).addScaledVector(c, w);
      if (nrm) n.copy(na).multiplyScalar(1 - u - w).addScaledVector(nb, u).addScaledVector(nc, w);
      else n.copy(e1).cross(e2);
      const key = single ? "0,0,0" : `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
      let s = slots.get(key);
      if (!s) slots.set(key, (s = { p: new THREE.Vector3(), n: new THREE.Vector3(), c: new THREE.Color(0, 0, 0), count: 0, key, on: [], every: 1, seen: 0 }));
      if (s.seen++ % s.every === 0) {
        s.on.push(p.clone());
        if (s.on.length >= 32) { s.on = s.on.filter((_, q) => q % 2 === 0); s.every *= 2; }
      }
      // Weight by area when there's one sample per triangle (single slot), so the center is the surface's center.
      const wgt = single ? area : 1;
      s.p.addScaledVector(p, wgt);
      if (s.count > 0 && n.dot(s.n) < 0) n.negate(); // both faces of a thin blade: align before summing
      s.n.addScaledVector(n, wgt);
      s.c.r += col.r * wgt; s.c.g += col.g * wgt; s.c.b += col.b * wgt;
      s.count += wgt;
    }
  }
  if (g !== source) g.dispose();
  return [...slots.values()].filter((s) => s.count > 0);
}

/** Rotation that lies on the surface (Y = normal) and points along the part's length (X). */
function surfaceQuaternion(normal: THREE.Vector3, center: THREE.Vector3, axis: BuildAxis): THREE.Quaternion {
  const ty = normal.clone().normalize();
  if (ty.lengthSq() < 0.5) ty.set(0, 1, 0);
  const tx = axis === "radial" ? new THREE.Vector3(center.x, 0, center.z) : axis === "x" ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  if (tx.lengthSq() < 1e-12) tx.set(1, 0, 0);
  tx.addScaledVector(ty, -tx.dot(ty));
  if (tx.lengthSq() < 1e-8) tx.set(0, 0, 1).addScaledVector(ty, -ty.z);
  tx.normalize();
  const tz = new THREE.Vector3().crossVectors(tx, ty);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, ty, tz));
}

function placePieces(source: THREE.BufferGeometry, input: BuildInput, span: number): Piece[] {
  const { spec, axis } = input;
  const single = spec.count <= 1;
  // A flat part (a disc center 1 mm high and 10 cm wide) would be cut as fine as its height: 260 000 pieces. Never
  // finer than 1/60 of its widest side (a part whose length is its widest side keeps its own count).
  if (!source.boundingBox) source.computeBoundingBox();
  const wide = Math.max(...source.boundingBox!.getSize(new THREE.Vector3()).toArray());
  const cell = single ? span : Math.max(span / spec.count, wide / Math.max(60, spec.count));
  const slots = sampleSlots(source, cell, single, new THREE.Color(input.color));
  const rand = rng(777 + spec.count * 31);
  const tilt = spec.tilt * 0.7; // up to ~40° each way
  const grid = spec.align === "grid" && spec.mode === "pieces" && !single;
  return slots.map((s) => {
    let center: THREE.Vector3, quat: THREE.Quaternion;
    if (grid) {
      const [ix, iy, iz] = s.key.split(",").map(Number);
      center = new THREE.Vector3((ix + 0.5) * cell, (iy + 0.5) * cell, (iz + 0.5) * cell);
      quat = new THREE.Quaternion();
    } else {
      center = s.p.clone().divideScalar(s.count);
      quat = surfaceQuaternion(s.n, center, axis);
    }
    if (tilt > 0) {
      quat.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((rand() - 0.5) * 2 * tilt, (rand() - 0.5) * 2 * tilt, (rand() - 0.5) * 2 * tilt)));
    }
    const r = () => 1 + spec.variation * (rand() * 1.4 - 0.6);
    const base = cell * spec.scale;
    const dims = new THREE.Vector3(base * r(), base * spec.thickness * r(), base * spec.width * r());
    const color = new THREE.Color(s.c.r / s.count, s.c.g / s.count, s.c.b / s.count);
    const start = rand() * 2;
    const dir = new THREE.Vector3(1, (rand() - 0.5) * 1.2, (rand() - 0.5) * 0.8).normalize();
    settle({ center, quat, dims }, s.on, spec.mode === "pieces" && spec.primitive === "torus");
    return { center, quat, dims, color, start, dir };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Step 4a: primitives

/** Unit primitive (fits −0.5…0.5, length along X), normals ready; cached per primitive, detail and level.
 *  Level 0 is the full look; 1 and 2 have fewer segments, for parts with very many pieces (see buildPart). */
const templates = new Map<string, THREE.BufferGeometry>();
function template(p: Primitive, fine: boolean, level = 0): THREE.BufferGeometry {
  const key = `${p}-${fine}-${level}`;
  let g = templates.get(key);
  if (g) return g;
  const L = Math.min(2, Math.max(0, level));
  switch (p) {
    case "cube": { const n = fine && L === 0 ? 8 : 1; g = new THREE.BoxGeometry(1, 1, 1, n, n, n); break; }
    case "sphere": g = new THREE.SphereGeometry(1, [20, 10, 6][L], [14, 7, 4][L]); break;
    case "gem": g = new THREE.IcosahedronGeometry(1, 0); break; // faceted, low-poly look
    case "cone": g = new THREE.ConeGeometry(1, 2, [20, 10, 6][L]).rotateZ(-Math.PI / 2); break; // tip points outward (+X)
    case "torus": g = new THREE.TorusGeometry(1, 0.35, [12, 6, 4][L], [28, 14, 8][L]).rotateX(Math.PI / 2); break; // lies flat
    case "capsule": g = new THREE.CapsuleGeometry(0.5, 1, [6, 3, 2][L], [14, 8, 6][L]).rotateZ(-Math.PI / 2); break; // long axis outward
  }
  g.computeBoundingBox();
  const b = g.boundingBox!;
  const size = b.getSize(new THREE.Vector3());
  const mid = b.getCenter(new THREE.Vector3());
  g.translate(-mid.x, -mid.y, -mid.z).scale(1 / size.x, 1 / size.y, 1 / size.z);
  g.deleteAttribute("uv");
  if (p === "cube") {
    // Box normals are already per-face and correct.
  } else if (p === "gem") {
    g.deleteAttribute("normal"); // its faces are separate already
    g.computeVertexNormals(); // faceted
  } else {
    g.deleteAttribute("normal");
    g = mergeVertices(g); // weld seams so smooth shapes have no visible seam line
    g.computeVertexNormals();
  }
  templates.set(key, g);
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// Step 5: per-corner data

interface Corner {
  color: THREE.Color; // the part's own color here
  along: number; // 0 base → 1 tip
  pieceStart: number; // the piece's random start on the ramp
  across: number; // position across the piece, about −0.8…0.8
}

/** Data for a corner: its spot in the piece's own space (−0.5…0.5), in part space, and its piece. */
function corner(local: THREE.Vector3, world: THREE.Vector3, piece: Piece, along: (p: THREE.Vector3) => number, lo: number, span: number, out: Corner) {
  out.color.copy(piece.color);
  out.along = THREE.MathUtils.clamp((along(world) - lo) / span, 0, 1);
  out.pieceStart = piece.start;
  out.across = local.dot(piece.dir) * 1.6;
}

/** Writes the per-corner data arrays into a geometry. */
function setCornerAttributes(g: THREE.BufferGeometry, col: Float32Array, al: Float32Array, pc: Float32Array) {
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aAlong", new THREE.BufferAttribute(al, 1));
  g.setAttribute("aPiece", new THREE.BufferAttribute(pc, 2));
}

/** Finds the piece nearest to a point, of several the first: from the point outward along x, until none can be nearer.
 *  A part can have thousands of pieces and as many links; asking every piece for every link held the page for over a second (2026-12-14). */
export function nearestOf<P extends { center: THREE.Vector3 }>(pieces: P[]): (at: THREE.Vector3) => P {
  const order = pieces.map((_, i) => i).sort((a, b) => pieces[a].center.x - pieces[b].center.x);
  const xs = Float64Array.from(order, (i) => pieces[i].center.x), n = xs.length;
  return (at) => {
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (xs[mid] < at.x) lo = mid + 1; else hi = mid; }
    let best = -1, d = Infinity;
    const look = (k: number) => {
      if ((xs[k] - at.x) ** 2 > d) return false;
      const i = order[k], q = pieces[i].center.distanceToSquared(at);
      if (q < d || (q === d && i < best)) { d = q; best = i; }
      return true;
    };
    for (let a = lo - 1, b = lo; a >= 0 || b < n;) {
      if (a >= 0) a = look(a) ? a - 1 : -1;
      if (b < n) b = look(b) ? b + 1 : n;
    }
    return pieces[Math.max(best, 0)];
  };
}

/** A link is a rod with three sides. */
const LINK_VERTS = 6;

function writePieces(pieces: Piece[], tpl: THREE.BufferGeometry, along: (p: THREE.Vector3) => number, lo: number, span: number, links: Link[]): THREE.BufferGeometry {
  const tPos = tpl.getAttribute("position"), tNrm = tpl.getAttribute("normal"), tIdx = tpl.index;
  const vPer = tPos.count, iPer = tIdx ? tIdx.count : vPer;
  const solid = pieces.length * vPer, total = solid + links.length * LINK_VERTS;
  const outPos = new Float32Array(total * 3);
  const outNrm = new Float32Array(total * 3);
  const outCol = new Float32Array(total * 3);
  const outAl = new Float32Array(total);
  const outPc = new Float32Array(total * 2);
  const outIdx = new Uint32Array(pieces.length * iPer + links.length * 18);
  const local = new THREE.Vector3(), world = new THREE.Vector3(), n = new THREE.Vector3();
  const cr: Corner = { color: new THREE.Color(), along: 0, pieceStart: 0, across: 0 };
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3();
  pieces.forEach((pc, pi) => {
    m.compose(pc.center, pc.quat, pc.dims);
    nm.getNormalMatrix(m);
    for (let k = 0; k < vPer; k++) {
      const v = pi * vPer + k;
      local.fromBufferAttribute(tPos, k);
      world.copy(local).applyMatrix4(m);
      world.toArray(outPos, v * 3);
      n.fromBufferAttribute(tNrm, k).applyMatrix3(nm).normalize();
      n.toArray(outNrm, v * 3);
      corner(local, world, pc, along, lo, span, cr);
      cr.color.toArray(outCol, v * 3);
      outAl[v] = cr.along;
      outPc[v * 2] = cr.pieceStart;
      outPc[v * 2 + 1] = cr.across;
    }
    for (let k = 0; k < iPer; k++) outIdx[pi * iPer + k] = (tIdx ? tIdx.getX(k) : k) + pi * vPer;
  });
  // links: three-sided rods, colored like the piece they reach
  const nearest = links.length ? nearestOf(pieces) : () => pieces[0];
  const ends = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  links.forEach((l, li) => {
    ends.subVectors(l.b, l.a).normalize();
    side.set(0, 1, 0).cross(ends);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(ends);
    side.normalize();
    up.crossVectors(ends, side);
    const near = nearest(l.b);
    const v0 = solid + li * LINK_VERTS;
    for (let k = 0; k < LINK_VERTS; k++) {
      const a = ((k % 3) / 3) * Math.PI * 2, v = v0 + k;
      n.copy(side).multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      n.toArray(outNrm, v * 3);
      world.copy(k < 3 ? l.a : l.b).addScaledVector(n, l.r);
      world.toArray(outPos, v * 3);
      near.color.toArray(outCol, v * 3);
      outAl[v] = THREE.MathUtils.clamp((along(world) - lo) / span, 0, 1);
      outPc[v * 2] = near.start;
    }
    for (let k = 0; k < 3; k++) {
      const a = v0 + k, b = v0 + ((k + 1) % 3);
      outIdx.set([a, b, a + 3, b, b + 3, a + 3], pieces.length * iPer + li * 18 + k * 6);
    }
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(outPos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(outNrm, 3));
  setCornerAttributes(out, outCol, outAl, outPc);
  out.setIndex(new THREE.BufferAttribute(outIdx, 1));
  out.computeBoundingSphere();
  return out;
}

/**
 * Pieces as instances (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md A): the primitive is stored once (the cached
 * template) and each piece is one record: its matrix (three rows), its color, its ramp start and gradient direction,
 * and the part's along / across ranges. scene/pieceInstances.ts rebuilds per corner on the GPU what writePieces
 * writes on the CPU (position, normal, aAlong, aPiece, aAcross), so a stem of ~700 pieces is ~60 KB instead of
 * ~25 MB, and growing only rewrites those records.
 */
function writePiecesInstanced(pieces: Piece[], tpl: THREE.BufferGeometry, axis: BuildAxis, lo: number, span: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", tpl.getAttribute("position"));
  g.setAttribute("normal", tpl.getAttribute("normal"));
  if (tpl.index) g.setIndex(tpl.index);
  const N = pieces.length;
  const r0 = new Float32Array(N * 4), r1 = new Float32Array(N * 4), r2 = new Float32Array(N * 4);
  const col = new Float32Array(N * 3), pc = new Float32Array(N * 4), rg = new Float32Array(N * 4), ax = new Float32Array(N);
  const m = new THREE.Matrix4(), box = new THREE.Box3(), c = new THREE.Vector3();
  pieces.forEach((p, i) => {
    m.compose(p.center, p.quat, p.dims);
    const e = m.elements;
    r0.set([e[0], e[4], e[8], e[12]], i * 4);
    r1.set([e[1], e[5], e[9], e[13]], i * 4);
    r2.set([e[2], e[6], e[10], e[14]], i * 4);
    p.color.toArray(col, i * 3);
    pc.set([p.start, p.dir.x, p.dir.y, p.dir.z], i * 4);
    for (let k = 0; k < 8; k++) box.expandByPoint(c.set(k & 1 ? 0.5 : -0.5, k & 2 ? 0.5 : -0.5, k & 4 ? 0.5 : -0.5).applyMatrix4(m));
  });
  // across for blades (axis x) runs over the part's width (z); the pieces' boxes stand in for their corners
  const zlo = box.isEmpty() ? 0 : box.min.z, zspan = box.isEmpty() ? 1 : box.max.z - box.min.z || 1e-3;
  for (let i = 0; i < N; i++) {
    rg.set([lo, span, zlo, zspan], i * 4);
    ax[i] = axis === "x" ? 0 : axis === "y" ? 1 : 2;
  }
  const inst = (a: Float32Array, n: number) => new THREE.InstancedBufferAttribute(a, n);
  g.setAttribute("iM0", inst(r0, 4));
  g.setAttribute("iM1", inst(r1, 4));
  g.setAttribute("iM2", inst(r2, 4));
  g.setAttribute("color", inst(col, 3));
  g.setAttribute("iPiece", inst(pc, 4));
  g.setAttribute("iRange", inst(rg, 4));
  g.setAttribute("iAxis", inst(ax, 1));
  g.instanceCount = N;
  if (box.isEmpty()) box.set(new THREE.Vector3(), new THREE.Vector3());
  g.boundingBox = box;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  // sharedFrom: the template's buffers are not this geometry's to free (scene/Plant.tsx disposeWrapper)
  g.userData = { pieceInstanced: true, sharedFrom: tpl };
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// Step 4b: fused — the pieces as ellipsoids, melted

/** The size of a melting grid cell for these pieces (fused.ts melt), a little on the large side. */
function meltCell(pieces: Piece[], links: Link[], k: number, detail: number): number {
  const box = new THREE.Box3(), c = new THREE.Vector3();
  for (const p of pieces) {
    const r = Math.max(p.dims.x, p.dims.y, p.dims.z) / 2 + k;
    box.expandByPoint(c.copy(p.center).addScalar(r)).expandByPoint(c.copy(p.center).addScalar(-r));
  }
  for (const l of links) box.expandByPoint(l.a).expandByPoint(l.b);
  box.getSize(c);
  return (Math.max(c.x, c.y, c.z) / Math.max(4, Math.round(detail) - 6));
}

function fusePieces(pieces: Piece[], spec: BuildSpec, along: (p: THREE.Vector3) => number, lo: number, span: number, linked: boolean): THREE.BufferGeometry {
  const avg = pieces.reduce((m, p) => m + (p.dims.x + p.dims.y + p.dims.z) / 3, 0) / Math.max(1, pieces.length);
  const k = spec.blend * avg * 0.8;
  const halves = pieces.map((p) => p.dims.clone().multiplyScalar(0.5));
  const links = linked ? linkPieces(pieces, span, false, 0) : [];
  // Anything thinner than a cell of the melting grid slips between its points and breaks into islands: keep every
  // piece and link wide enough to be seen by it.
  const cell = linked ? meltCell(pieces, links, k, spec.detail) : 0;
  if (linked) for (const h of halves) h.clampScalar(cell * 0.75, Infinity);
  const g = melt([
    ...pieces.map((p, i) => ellipsoidPiece(p.center, p.quat, halves[i], k)),
    ...links.map((l) => stalkPiece(l.a, l.b, Math.max(l.r, cell * 0.9), Math.max(l.r, cell * 0.9), k)),
  ], k, spec.detail);
  // Each surface point blends the color of nearby pieces (closer = stronger), so colors melt at the joins;
  // it belongs to the closest piece for the "piece" ramp.
  const P = g.getAttribute("position");
  const col = new Float32Array(P.count * 3), al = new Float32Array(P.count), pcA = new Float32Array(P.count * 2);
  const w = new THREE.Vector3(), local = new THREE.Vector3(), sum = new THREE.Color();
  const cr: Corner = { color: new THREE.Color(), along: 0, pieceStart: 0, across: 0 };
  const inv = pieces.map((p) => new THREE.Matrix4().compose(p.center, p.quat, p.dims).invert());
  const reach = avg * 2, reach2 = reach * reach;
  // Pieces sorted into a grid of `reach`-sized cells, so each vertex only looks at the pieces around it (a melted
  // part can have hundreds of pieces and over 100 000 vertices; checking every pair took ~0.4 s).
  const N = pieces.length;
  const pc = new Float64Array(N * 3), pcol = new Float32Array(N * 3);
  pieces.forEach((p, pi) => {
    pc[pi * 3] = p.center.x; pc[pi * 3 + 1] = p.center.y; pc[pi * 3 + 2] = p.center.z;
    pcol[pi * 3] = p.color.r; pcol[pi * 3 + 1] = p.color.g; pcol[pi * 3 + 2] = p.color.b;
  });
  const cellKey = (x: number, y: number, z: number) => ((x + 1e5) * 2e5 + (y + 1e5)) * 2e5 + (z + 1e5); // exact below 2^53
  const grid = new Map<number, number[]>();
  for (let pi = 0; pi < N; pi++) {
    const k = cellKey(Math.floor(pc[pi * 3] / reach), Math.floor(pc[pi * 3 + 1] / reach), Math.floor(pc[pi * 3 + 2] / reach));
    const list = grid.get(k);
    if (list) list.push(pi);
    else grid.set(k, [pi]);
  }
  const nearCache = new Map<number, number[]>(); // a cell's own pieces and its 26 neighbors'
  let total = 0, best = -1, bestD = Infinity, sr = 0, sg = 0, sb = 0;
  const visit = (pi: number, x: number, y: number, z: number) => {
    const ex = x - pc[pi * 3], ey = y - pc[pi * 3 + 1], ez = z - pc[pi * 3 + 2];
    const d2 = ex * ex + ey * ey + ez * ez + 1e-9;
    if (d2 < bestD) { bestD = d2; best = pi; }
    if (d2 > reach2 && total > 0) return; // far pieces barely count
    const wt = 1 / (d2 * d2);
    sr += pcol[pi * 3] * wt; sg += pcol[pi * 3 + 1] * wt; sb += pcol[pi * 3 + 2] * wt;
    total += wt;
  };
  for (let i = 0; i < P.count; i++) {
    w.fromBufferAttribute(P, i);
    total = 0; best = -1; bestD = Infinity; sr = sg = sb = 0;
    const cx = Math.floor(w.x / reach), cy = Math.floor(w.y / reach), cz = Math.floor(w.z / reach);
    const ck = cellKey(cx, cy, cz);
    let near = nearCache.get(ck);
    if (!near) {
      near = [];
      for (let dz = -1; dz <= 1; dz++)
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const list = grid.get(cellKey(cx + dx, cy + dy, cz + dz));
            if (list) near.push(...list);
          }
      nearCache.set(ck, near);
    }
    for (let q = 0; q < near.length; q++) visit(near[q], w.x, w.y, w.z);
    if (best < 0) for (let pi = 0; pi < N; pi++) visit(pi, w.x, w.y, w.z); // nothing close (very big pieces): look at all
    sum.setRGB(sr, sg, sb);
    col[i * 3] = sum.r / total;
    col[i * 3 + 1] = sum.g / total;
    col[i * 3 + 2] = sum.b / total;
    local.copy(w).applyMatrix4(inv[best]);
    corner(local, w, pieces[best], along, lo, span, cr);
    al[i] = cr.along;
    pcA[i * 2] = cr.pieceStart;
    pcA[i * 2 + 1] = cr.across;
  }
  setCornerAttributes(g, col, al, pcA);
  return g;
}

/** Position along the part (0 base → 1 tip) of every vertex, by its axis. */
function alongRange(g: THREE.BufferGeometry, along: (p: THREE.Vector3) => number) {
  const pos = g.getAttribute("position");
  const v = new THREE.Vector3();
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const t = along(v.fromBufferAttribute(pos, i));
    lo = Math.min(lo, t);
    hi = Math.max(hi, t);
  }
  return { lo, span: hi - lo || 1e-3 };
}

/**
 * Makes sure a geometry has the "aAlong" attribute (0 base → 1 tip) that Material → Color reads. Blades and
 * rebuilt parts write their own; for the rest (stem, bud, center, receptacle) it's measured along `axis`.
 */
export function ensureAlong(g: THREE.BufferGeometry, axis: BuildAxis): THREE.BufferGeometry {
  if (g.userData.pieceInstanced) return g; // worked out per corner in the shader (scene/pieceInstances.ts)
  if (!g.getAttribute("position")) return g; // an empty part (not grown yet)
  ensureAcross(g, axis);
  if (g.getAttribute("aAlong")) return g;
  const along = alongFn(axis);
  const { lo, span } = alongRange(g, along);
  const pos = g.getAttribute("position");
  const al = new Float32Array(pos.count);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) al[i] = (along(v.fromBufferAttribute(pos, i)) - lo) / span;
  g.setAttribute("aAlong", new THREE.BufferAttribute(al, 1));
  return g;
}

/**
 * "aAcross" (0 → 1 across the part), the second coordinate a picture is wrapped with (Color → Image). Blades
 * write their own; otherwise: blades (axis x) = position across the width (z), round parts = angle around the axis.
 */
function ensureAcross(g: THREE.BufferGeometry, axis: BuildAxis) {
  if (g.getAttribute("aAcross")) return;
  const pos = g.getAttribute("position");
  const ac = new Float32Array(pos.count);
  if (axis === "x") {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pos.count; i++) { lo = Math.min(lo, pos.getZ(i)); hi = Math.max(hi, pos.getZ(i)); }
    const span = hi - lo || 1e-3;
    for (let i = 0; i < pos.count; i++) ac[i] = (pos.getZ(i) - lo) / span;
  } else {
    for (let i = 0; i < pos.count; i++) ac[i] = Math.atan2(pos.getZ(i), pos.getX(i)) / (2 * Math.PI) + 0.5;
  }
  g.setAttribute("aAcross", new THREE.BufferAttribute(ac, 1));
}

/** Rebuilds `source` as pieces or a fused blob (only call when spec.mode isn't "smooth"). */
export function buildPart(source: THREE.BufferGeometry, input: BuildInput): THREE.BufferGeometry {
  // nothing to rebuild: a part not grown yet is an empty geometry (layout.ts), e.g. a seedling's flowers
  if (!source.getAttribute("position")) return source;
  const along = alongFn(input.axis);
  const { lo, span } = alongRange(source, along);
  const pieces = placePieces(source, input, span);
  if (input.spec.mode === "fused") return fusePieces(pieces, input.spec, along, lo, span, !!input.linked);
  // Garden triangle budget (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md E): a round fruit built from count 14
  // spheres is ~1 000 spheres of ~670 triangles, 708 000 triangles a plant, most of the garden's GPU time. Past the
  // budget, step down to primitives with fewer segments; each piece is small, so they look the same in the garden.
  let level = 0;
  let tpl = template(input.spec.primitive, input.fine, 0);
  const tris = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  const budget = input.spec.budget;
  // A view whose scale never changes (the flower row): segments of about a pixel are enough, and of pieces far smaller
  // than a pixel only as many as there are pixels to fill (a 3 mm center had 22 000 of them, 380 000 triangles).
  const sight = input.spec.sight;
  if (sight) {
    const wide = pieces.reduce((m, q) => Math.max(m, q.dims.x, q.dims.y, q.dims.z), 0) / sight;
    level = wide < 4 ? 2 : wide < 16 ? 1 : 0;
    if (level) tpl = template(input.spec.primitive, input.fine, level);
    const r = span / sight, most = Math.max(64, Math.round(40 * r * r));
    if (wide < 1 && pieces.length > most) {
      const step = pieces.length / most, kept: Piece[] = [];
      for (let i = 0; i < most; i++) { const q = pieces[Math.floor(i * step)]; kept.push({ ...q, dims: q.dims.clone().multiplyScalar(Math.min(2, Math.sqrt(step))) }); }
      pieces.length = 0;
      pieces.push(...kept);
    }
  }
  if (budget) while (level < 2 && pieces.length * tris(tpl) > budget) tpl = template(input.spec.primitive, input.fine, ++level);
  // Still past it at the simplest primitive (a part of hundreds of pieces, 2026-12-10: 462 spheres, 22 000 triangles
  // a leaf, ~40 million in the garden): keep an even share of the pieces, each a little bigger so they cover the same.
  if (budget && pieces.length * tris(tpl) > budget) {
    const keep = Math.max(1, Math.floor(budget / tris(tpl)));
    const step = pieces.length / keep;
    const grow = Math.min(1.8, Math.sqrt(step));
    const kept: Piece[] = [];
    for (let i = 0; i < keep; i++) {
      const q = pieces[Math.floor(i * step)];
      kept.push({ ...q, dims: q.dims.clone().multiplyScalar(grow) });
    }
    pieces.length = 0;
    pieces.push(...kept);
  }
  if (input.instanced) return writePiecesInstanced(pieces, tpl, input.axis, lo, span);
  const links = input.linked ? linkPieces(pieces, span, input.spec.primitive === "torus") : [];
  return writePieces(pieces, tpl, along, lo, span, links);
}
