// Garden shapes 形体 (owner, 2026-12-09): white objects placed in the bed for vines to climb (VineView.tsx, vine.ts).
// Each type is one shared geometry, 1 m across and standing on y = 0; a prop is that geometry placed, scaled and turned.
import * as THREE from "three";
import { ground, groundAt } from "./ground";
import { MOST_SCHOLARS, buildScholar } from "./scholar";
import type { ShapeMat } from "./shapeMaterials";

// Shape tool, phase 1 (owner, 2026-12-12): garden elements instead of plain solids. Ground: Rock (irregular, each its
// own), Pebble (a brush: envField `pebble`, garden/Pebbles.tsx). Built: Wall, Pillar, Arch, Frame (Grid trellis,
// Tower obelisk, or Draw a tube). The older solids stay drawable for saved gardens but are no longer offered.
export type PropType = "rock" | "scholar" | "pillar" | "grid" | "tower" | "sphere" | "box" | "cylinder" | "cone" | "torus" | "arch" | "wall" | "tube";
/** What the Shape panel offers: "pebble" is a brush, "frame" opens Grid / Tower / Draw. */
export type ShapePick = "draw" | "rock" | "pebble" | "mound" | "wall" | "pillar" | "arch" | "frame";
export const SHAPE_PICKS: { id: ShapePick; label: string }[] = [
  { id: "draw", label: "Draw" }, // a tube along the stroke (type "tube"); first (owner, 2026-12-13)
  { id: "rock", label: "Rock" },
  { id: "pebble", label: "Pebble" },
  { id: "mound", label: "Mound" },
  { id: "wall", label: "Wall" },
  { id: "pillar", label: "Pillar" },
  { id: "arch", label: "Arch" },
  { id: "frame", label: "Frame" },
];
export const FRAME_TYPES: { id: PropType; label: string }[] = [
  { id: "grid", label: "Grid" },
  { id: "tower", label: "Tower" },
];
/** Hold and drag to build a row (owner, 2026-12-12: "keep building while the button is held, e.g. pillars and
 *  walls"): how far apart along the drag (m at size 1) and which way each piece faces. "along": its width follows the
 *  drag, end to end (a trellis fence); a wall is drawn as one curved wall instead (GardenView); "across": it spans the drag (arches make a tunnel); "dots": a piece
 *  every so often (a colonnade). Other types are placed one per click. */
export const ROW_BUILD: Partial<Record<PropType, { gap: number; face: "along" | "across" | "dots" }>> = {
  grid: { gap: 1.0, face: "along" },
  arch: { gap: 0.6, face: "across" },
  pillar: { gap: 0.9, face: "dots" },
};

/** Every type's name (the picked shape's title). */
export const PROP_TYPES: { id: PropType; label: string }[] = [
  { id: "rock", label: "Rock" },
  { id: "scholar", label: "Scholar's rock" },
  { id: "wall", label: "Wall" },
  { id: "pillar", label: "Pillar" },
  { id: "arch", label: "Arch" },
  { id: "grid", label: "Grid frame" },
  { id: "tower", label: "Tower frame" },
  { id: "tube", label: "Drawn frame" },
  { id: "sphere", label: "Sphere" },
  { id: "box", label: "Box" },
  { id: "cylinder", label: "Cylinder" },
  { id: "cone", label: "Cone" },
  { id: "torus", label: "Ring" },
];

export interface GardenProp {
  id: number;
  type: PropType;
  x: number;
  y: number; // base height (0 = on the ground, more when stacked on another shape)
  z: number;
  size: number; // m
  rot: number; // radians about Y
  /** Drawn tube (owner, 2026-12-10: draw a path, it becomes a volume): the path's points x, y, z in the prop's frame
   *  (metres at size 1, around x, z = 0), and the tube's radius in that frame. */
  path?: number[];
  thick?: number;
  /** Rock: its own shape (a seed), so no two rocks are alike. */
  seed?: number;
  /** Its material (shapeMaterials.ts; old saves may hold the first version's names); none = the type's default. */
  mat?: ShapeMat | string;
  /** Echo: the colour it takes from a flower in the garden (hex), and that flower's name. */
  tint?: string;
  echo?: string;
  /** The garden day it was set (weathering counts from here; none = day 0). */
  born?: number;
}

/** A steady random number from a seed. */
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
/** A rock: a lumpy, faceted stone about 1 m across, lower than wide, its base sunk flat on the ground. */
const ROCKS = new Map<number, THREE.BufferGeometry>();
function rockGeometry(seed: number): THREE.BufferGeometry {
  let g = ROCKS.get(seed);
  if (g) return g;
  const ico = new THREE.IcosahedronGeometry(0.5, 1);
  const pos = ico.getAttribute("position") as THREE.BufferAttribute;
  // the same corner shared by several faces moves the same way: key by its position
  const moved = new Map<string, THREE.Vector3>();
  const sx = 0.8 + rnd(seed) * 0.45, sy = 0.45 + rnd(seed + 1) * 0.35, sz = 0.7 + rnd(seed + 2) * 0.45;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
    let m = moved.get(k);
    if (!m) {
      const h = rnd(seed * 31 + moved.size * 7.3);
      m = v.clone().multiplyScalar(0.78 + h * 0.4);
      m.set(m.x * sx, Math.max(-0.05, m.y * sy + 0.18), m.z * sz); // sunk: the base flat just under the ground
      moved.set(k, m);
    }
    pos.setXYZ(i, m.x, m.y, m.z);
  }
  g = ico; // its faces are separate already
  g.computeVertexNormals(); // faceted
  // each facet a slightly different stone white, a few cooler or warmer, and the lower faces a touch darker (as soil
  // and shade weather a real stone): reads as stone, not as a plastic solid (2026-12-12, materials)
  const p2 = g.getAttribute("position") as THREE.BufferAttribute, col = new Float32Array(p2.count * 3);
  const tint = rnd(seed + 9) - 0.5; // this rock's own cast: a little warm or a little cool
  for (let f = 0; f < p2.count; f += 3) {
    const low = Math.min(p2.getY(f), p2.getY(f + 1), p2.getY(f + 2)) < 0.05 ? 0.94 : 1;
    const v = (0.86 + rnd(seed * 13 + f) * 0.12) * low;
    for (let k = 0; k < 3; k++) col.set([v * (1 + tint * 0.04), v, v * (1 - tint * 0.04)], (f + k) * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  ROCKS.set(seed, g);
  return g;
}
// ── Curved wall (owner, 2026-12-12: "walls can bend along the dragged curve") ──────────────────────────────────────
/** Wall height and thickness at size 1 (as the straight wall). */
export const WALL_H = 0.8, WALL_T = 0.08;
const CURVED = new WeakMap<number[], Map<string, THREE.BufferGeometry>>();
/** The smooth line a curved wall runs along: its path (x, 0, z in its frame at size 1) through a centripetal
 *  Catmull-Rom, sampled every 5 cm. */
export function wallLine(path: number[]): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i + 2 < path.length; i += 3) pts.push(new THREE.Vector3(path[i], 0, path[i + 2]));
  if (pts.length < 2) return pts;
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const n = Math.max(2, Math.ceil(curve.getLength() / 0.05));
  return curve.getSpacedPoints(n);
}
/** One wall along the drawn curve: two faces, a top and two ends, its foot following the ground under each point
 *  (a mound under it raises that part), the wall standing WALL_H above it. Cached per path, size and ground. */
function curvedWall(p: GardenProp): THREE.BufferGeometry {
  const path = p.path!;
  let bySize = CURVED.get(path);
  if (!bySize) CURVED.set(path, (bySize = new Map()));
  const key = `${p.size}|${p.x}|${p.z}|${ground.v}`;
  let g = bySize.get(key);
  if (g) return g;
  if (bySize.size > 6) { for (const old of bySize.values()) old.dispose(); bySize.clear(); }
  const line = wallLine(path), n = line.length, t = WALL_T / 2;
  const base = groundAt(p.x, p.z);
  const pos: number[] = [], idx: number[] = [];
  // per point: left foot, left top, right foot, right top
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len; dz /= len;
    const nx = -dz, nz = dx, q = line[i];
    const foot = (groundAt(p.x + q.x * p.size, p.z + q.z * p.size) - base) / p.size;
    pos.push(q.x + nx * t, foot, q.z + nz * t, q.x + nx * t, foot + WALL_H, q.z + nz * t,
      q.x - nx * t, foot, q.z - nz * t, q.x - nx * t, foot + WALL_H, q.z - nz * t);
  }
  // wound so each face looks outward (checked: the order below as written faces inward, so it is reversed here)
  const quad = (a: number, b: number, c: number, d: number) => idx.push(a, c, b, a, d, c);
  for (let i = 0; i + 1 < n; i++) {
    const k = i * 4, m = k + 4;
    quad(k, k + 1, m + 1, m); // left face
    quad(k + 2, m + 2, m + 3, k + 3); // right face
    quad(k + 1, k + 3, m + 3, m + 1); // top
  }
  quad(0, 2, 3, 1); // start end
  const e = (n - 1) * 4;
  quad(e, e + 1, e + 3, e + 2); // far end
  // flat-shaded faces: split so each face has its own normals
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  g = geo.toNonIndexed();
  geo.dispose();
  g.computeVertexNormals();
  g.computeBoundingSphere();
  bySize.set(key, g);
  return g;
}

/** Thin bars as one geometry: each [x0, y0, z0, x1, y1, z1] a round bar of radius r. */
function bars(list: number[][], r: number): THREE.BufferGeometry {
  const parts = list.map(([x0, y0, z0, x1, y1, z1]) => {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1);
    const len = a.distanceTo(b);
    const c = new THREE.CylinderGeometry(r, r, len, 8, 1);
    c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
    c.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return c;
  });
  return mergeAll(parts);
}

/** A drawn path → the tube it becomes: smoothed through its points, round ends. Cached per path array. */
const TUBES = new WeakMap<number[], Map<number, THREE.BufferGeometry>>();
function tubeGeometry(path: number[], thick: number): THREE.BufferGeometry {
  let byThick = TUBES.get(path);
  if (!byThick) TUBES.set(path, (byThick = new Map()));
  let g = byThick.get(thick);
  if (g) return g;
  g = buildTube(path, thick);
  byThick.set(thick, g);
  return g;
}
/** A new (uncached) tube along the path: the preview while drawing; dispose it yourself. */
export function buildTube(path: number[], thick: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i + 2 < path.length; i += 3) pts.push(new THREE.Vector3(path[i], path[i + 1], path[i + 2]));
  if (pts.length < 2) pts.push(pts[0].clone().add(new THREE.Vector3(0.01, 0, 0)));
  const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal");
  const len = curve.getLength();
  const tube = new THREE.TubeGeometry(curve, Math.max(8, Math.min(400, Math.round(len / 0.03))), thick, 16, false);
  // round ends: a half sphere on each
  const ends = [0, 1].map((t) => {
    const cap = new THREE.SphereGeometry(thick, 16, 8);
    cap.translate(...curve.getPointAt(t).toArray());
    return cap;
  });
  const g = mergeAll([tube, ...ends]);
  g.computeBoundingSphere();
  return g;
}
function mergeAll(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (const g of list) {
    const base = pos.length / 3;
    pos.push(...(g.getAttribute("position").array as Float32Array));
    nor.push(...(g.getAttribute("normal").array as Float32Array));
    const ix = g.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(ix.getX(i) + base);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setIndex(idx);
  return out;
}

/** Drawn along a line through the air: a tube or a scholar's rock. They keep the heights they were drawn at. */
export const isDrawn = (type: PropType) => type === "tube" || type === "scholar";
// The stones in use, the last used at the end. By what they are made of, not by object: the vine worker gets new objects each time.
const STONES = new Map<string, THREE.BufferGeometry>();
function scholarGeometry(p: GardenProp): THREE.BufferGeometry {
  const key = `${p.seed ?? p.id}|${p.thick}|${p.path!.join()}`, g = STONES.get(key) ?? buildScholar(p.path!, p.thick ?? 0.16, p.seed ?? p.id);
  STONES.delete(key);
  STONES.set(key, g);
  if (STONES.size > MOST_SCHOLARS + 2) { const [old, was] = STONES.entries().next().value!; was.dispose(); STONES.delete(old); }
  return g;
}

/** The geometry of this prop: its type's shared one, or its own drawn tube. */
export function propGeometryOf(p: GardenProp): THREE.BufferGeometry {
  if (p.type === "rock") return rockGeometry(p.seed ?? p.id);
  if (p.type === "scholar" && p.path) return scholarGeometry(p);
  if (p.type === "wall" && p.path) return curvedWall(p);
  return p.type === "tube" && p.path ? tubeGeometry(p.path, p.thick ?? 0.05) : propGeometry(p.type);
}

/** Centre and radius of a prop in garden space (for "is this stroke on that shape"). */
export function propBounds(p: GardenProp): { x: number; y: number; z: number; r: number } {
  if (!p.path) return { x: p.x, y: baseY(p) + p.size * 0.5, z: p.z, r: p.size * 0.5 };
  const b = propGeometryOf(p).boundingSphere!;
  const c = Math.cos(p.rot), s = Math.sin(p.rot);
  const lx = b.center.x * p.size, lz = b.center.z * p.size;
  return { x: p.x + lx * c + lz * s, y: p.y + b.center.y * p.size, z: p.z - lx * s + lz * c, r: b.radius * p.size };
}

const GEO = new Map<PropType, THREE.BufferGeometry>();
export function propGeometry(type: PropType): THREE.BufferGeometry {
  if (type === "tube") type = "cylinder"; // a drawn tube without its path (should not happen)
  let g = GEO.get(type);
  if (g) return g;
  switch (type) {
    case "sphere": g = new THREE.SphereGeometry(0.5, 48, 32).translate(0, 0.5, 0); break;
    case "box": g = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4).translate(0, 0.5, 0); break;
    case "cylinder": g = new THREE.CylinderGeometry(0.3, 0.3, 1, 40, 4).translate(0, 0.5, 0); break;
    case "cone": g = new THREE.ConeGeometry(0.4, 1, 40, 4).translate(0, 0.5, 0); break;
    case "torus": g = new THREE.TorusGeometry(0.38, 0.12, 24, 64).translate(0, 0.5, 0); break;
    // a garden arch to walk through (2026-12-12; was only a half ring on the ground): two posts 0.9 m tall and the
    // half ring over them, 1 m wide and 1.35 m tall at size 1
    case "arch": g = mergeAll([
      new THREE.TorusGeometry(0.45, 0.05, 16, 64, Math.PI).translate(0, 0.9, 0),
      new THREE.CylinderGeometry(0.05, 0.055, 0.9, 16).translate(-0.45, 0.45, 0),
      new THREE.CylinderGeometry(0.05, 0.055, 0.9, 16).translate(0.45, 0.45, 0),
    ]); break;
    case "wall": g = new THREE.BoxGeometry(1.2, 0.8, 0.08, 6, 4, 1).translate(0, 0.4, 0); break;
    case "rock": case "scholar": g = rockGeometry(1); break;
    // a slim column 1.6 m tall (at size 1), a little wider at the foot
    case "pillar": g = new THREE.CylinderGeometry(0.07, 0.09, 1.6, 24, 4).translate(0, 0.8, 0); break;
    case "grid": {
      // a trellis panel 1 m wide, 1.6 m tall: two posts, rails and uprights every 20 cm
      const L: number[][] = [[-0.5, 0, 0, -0.5, 1.6, 0], [0.5, 0, 0, 0.5, 1.6, 0]];
      for (let y = 0.2; y <= 1.6 + 1e-6; y += 0.2) L.push([-0.5, y, 0, 0.5, y, 0]);
      for (let x = -0.3; x <= 0.3 + 1e-6; x += 0.2) L.push([x, 0.1, 0, x, 1.6, 0]);
      g = bars(L, 0.012);
      break;
    }
    case "tower": {
      // an obelisk 1.7 m tall: four legs from a 0.5 m square up to a point, with rings of rails
      const L: number[][] = [], top: [number, number, number] = [0, 1.7, 0];
      const c = [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]];
      for (const [x, z] of c) L.push([x, 0, z, ...top]);
      for (const t of [0.15, 0.35, 0.55, 0.75]) {
        const k = 1 - t, y = 1.7 * t;
        for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4]; L.push([ax * k, y, az * k, bx * k, y, bz * k]); }
      }
      g = bars(L, 0.014);
      break;
    }
  }
  g.computeBoundingSphere();
  GEO.set(type, g);
  return g;
}

/** A shape's base height in the garden: its own height above the ground plus the ground under it, which a mound
 *  raises (phase 3); a drawn one keeps the heights it was drawn at. */
export const baseY = (p: GardenProp) => p.y + (isDrawn(p.type) ? 0 : groundAt(p.x, p.z));
export function propMatrix(p: GardenProp, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.compose(new THREE.Vector3(p.x, baseY(p), p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(p.size, p.size, p.size));
}

/** Stand-alone meshes of the props (not in the scene), for raycasting while a vine is grown. */
export function propMeshes(props: GardenProp[]): THREE.Mesh[] {
  return props.map((p) => {
    const m = new THREE.Mesh(propGeometryOf(p));
    m.matrixAutoUpdate = false;
    propMatrix(p, m.matrix);
    m.matrixWorld.copy(m.matrix);
    return m;
  });
}

// ── Vines hosted on a shape (owner, 2026-12-10: "vines follow the shape live while it is dragged", as the reference
// VegetationGeneratorThreeJS keeps ivy on its model) ─────────────────────────────────────────────────────────────
// A vine drawn mostly on one shape keeps its stroke in that shape's own frame: turned back by its rotation and divided
// by its size. It is then drawn inside the shape's transform (place + turn), so moving or turning the shape moves the
// vine with no regrowing and no new memory; only a new size regrows it (branch spacing is in metres).

/** The shape most of this stroke lies on (x, y, z, nx, ny, nz per sample), if any. */
export function hostOf(stroke: number[], props: GardenProp[]): GardenProp | undefined {
  let best: GardenProp | undefined, most = 0;
  for (const p of props) {
    const b = propBounds(p), reach2 = (b.r * 1.6) ** 2;
    let n = 0;
    for (let i = 0; i < stroke.length; i += 6) if ((stroke[i] - b.x) ** 2 + (stroke[i + 1] - b.y) ** 2 + (stroke[i + 2] - b.z) ** 2 <= reach2) n++;
    if (n > most) { most = n; best = p; }
  }
  return most * 6 > stroke.length * 0.6 ? best : undefined;
}

/** Garden-space samples → the host's frame (1 = its size), or back (`toWorld`), or to its unscaled frame (`metres`). */
export function strokeFrame(stroke: number[], host: GardenProp, to: "local" | "world" | "metres"): number[] {
  const out = stroke.slice();
  const c = Math.cos(host.rot), s = Math.sin(host.rot);
  for (let i = 0; i < out.length; i += 6) {
    for (const o of [0, 3]) {
      let x = out[i + o], y = out[i + o + 1], z = out[i + o + 2];
      const point = o === 0;
      if (to === "local") {
        if (point) { x -= host.x; y -= baseY(host); z -= host.z; }
        // turn by −rot about Y (three: x' = x cos + z sin, z' = −x sin + z cos turns by +rot)
        [x, z] = [x * c - z * s, x * s + z * c];
        if (point) { x /= host.size; y /= host.size; z /= host.size; }
      } else {
        if (point) { x *= host.size; y *= host.size; z *= host.size; }
        if (to === "world") {
          [x, z] = [x * c + z * s, -x * s + z * c];
          if (point) { x += host.x; y += baseY(host); z += host.z; }
        }
      }
      out[i + o] = x; out[i + o + 1] = y; out[i + o + 2] = z;
    }
  }
  return out;
}

/** The shapes as seen from the host's unscaled frame (the host at the origin, unturned). */
export function propsAround(props: GardenProp[], host: GardenProp): GardenProp[] {
  const c = Math.cos(host.rot), s = Math.sin(host.rot);
  return props.map((p) => {
    const x = p.x - host.x, z = p.z - host.z;
    // heights as they stand on the ground here (the vine worker has no ground: it places them at y as given)
    return { ...p, x: x * c - z * s, y: baseY(p) - baseY(host), z: x * s + z * c, rot: p.rot - host.rot };
  });
}

// ── Drawing a tube (owner, 2026-12-10: "draw a path and it becomes a volume") ─────────────────────────────────────
/** The points under the pointer while drawing (garden space, the surface under it), and the drawing's settings. */
export const DRAW_STEP = 0.04;
/** Where a line starts decides how its stone is eaten, so it looks the same while it is drawn and after. */
const strokeSeed = (points: number[]) => Math.round(Math.abs(points[0] * 9173 + points[2] * 7919) * 10) % 100000;
/** A drawn stroke → a tube prop, or a scholar's rock (`type`; that one stands on the line's start): lifted off the surface by its radius, raised into an arch by `rise` (m, the middle
 *  highest, the ends where they were drawn), smoothed, and centred on its own x, z. */
export function pathProp(points: number[], thick: number, rise: number, type: "tube" | "scholar" = "tube"): Omit<GardenProp, "id"> | undefined {
  const n = points.length / 3;
  if (n < 2) return undefined;
  // arc length along the stroke, for the arch
  const at: number[] = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 1] - points[i * 3 - 2], points[i * 3 + 2] - points[i * 3 - 1]));
  const L = at[n - 1];
  if (L < 0.1) return undefined;
  // keep a point every ~8 cm (the curve smooths between them), always the last
  const keep: number[] = [];
  let last = -1;
  for (let i = 0; i < n; i++) if (i === 0 || i === n - 1 || at[i] - last >= 0.08) { keep.push(i); last = at[i]; }
  let cx = 0, cz = 0;
  for (const i of keep) { cx += points[i * 3]; cz += points[i * 3 + 2]; }
  cx /= keep.length; cz /= keep.length;
  const path: number[] = [];
  for (const i of keep) {
    const y = points[i * 3 + 1] + (type === "tube" ? thick : 0) + rise * Math.sin((Math.PI * at[i]) / L);
    path.push(...[points[i * 3] - cx, y, points[i * 3 + 2] - cz].map((v) => Math.round(v * 1000) / 1000));
  }
  return { type, x: cx, y: 0, z: cz, size: 1, rot: 0, path, thick, ...(type === "scholar" ? { seed: strokeSeed(points) } : {}) };
}
