// Garden shapes 形体 (owner, 2026-12-09): white objects placed in the bed for vines to climb (VineView.tsx, vine.ts).
// Each type is one shared geometry, 1 m across and standing on y = 0; a prop is that geometry placed, scaled and turned.
import * as THREE from "three";

export type PropType = "sphere" | "box" | "cylinder" | "cone" | "torus" | "arch" | "wall" | "tube";
export const PROP_TYPES: { id: PropType; label: string }[] = [
  { id: "tube", label: "Draw" },
  { id: "sphere", label: "Sphere" },
  { id: "box", label: "Box" },
  { id: "cylinder", label: "Cylinder" },
  { id: "cone", label: "Cone" },
  { id: "torus", label: "Ring" },
  { id: "arch", label: "Arch" },
  { id: "wall", label: "Wall" },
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

/** The geometry of this prop: its type's shared one, or its own drawn tube. */
export function propGeometryOf(p: GardenProp): THREE.BufferGeometry {
  return p.type === "tube" && p.path ? tubeGeometry(p.path, p.thick ?? 0.05) : propGeometry(p.type);
}

/** Centre and radius of a prop in garden space (for "is this stroke on that shape"). */
export function propBounds(p: GardenProp): { x: number; y: number; z: number; r: number } {
  if (p.type !== "tube" || !p.path) return { x: p.x, y: p.y + p.size * 0.5, z: p.z, r: p.size * 0.5 };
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
    case "arch": g = new THREE.TorusGeometry(0.45, 0.07, 16, 64, Math.PI); break;
    case "wall": g = new THREE.BoxGeometry(1.2, 0.8, 0.08, 6, 4, 1).translate(0, 0.4, 0); break;
  }
  g.computeBoundingSphere();
  GEO.set(type, g);
  return g;
}

export function propMatrix(p: GardenProp, out = new THREE.Matrix4()): THREE.Matrix4 {
  return out.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.rot), new THREE.Vector3(p.size, p.size, p.size));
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
        if (point) { x -= host.x; y -= host.y; z -= host.z; }
        // turn by −rot about Y (three: x' = x cos + z sin, z' = −x sin + z cos turns by +rot)
        [x, z] = [x * c - z * s, x * s + z * c];
        if (point) { x /= host.size; y /= host.size; z /= host.size; }
      } else {
        if (point) { x *= host.size; y *= host.size; z *= host.size; }
        if (to === "world") {
          [x, z] = [x * c + z * s, -x * s + z * c];
          if (point) { x += host.x; y += host.y; z += host.z; }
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
    return { ...p, x: x * c - z * s, y: p.y - host.y, z: x * s + z * c, rot: p.rot - host.rot };
  });
}

// ── Drawing a tube (owner, 2026-12-10: "draw a path and it becomes a volume") ─────────────────────────────────────
/** The points under the pointer while drawing (garden space, the surface under it), and the drawing's settings. */
export const DRAW_STEP = 0.04;
/** A drawn stroke → a tube prop: lifted off the surface by its radius, raised into an arch by `rise` (m, the middle
 *  highest, the ends where they were drawn), smoothed, and centred on its own x, z. */
export function pathProp(points: number[], thick: number, rise: number): Omit<GardenProp, "id"> | undefined {
  const n = points.length / 3;
  if (n < 2) return undefined;
  // arc length along the stroke, for the arch
  const at: number[] = [0];
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(points[i * 3] - points[i * 3 - 3], points[i * 3 + 2] - points[i * 3 - 1]));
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
    const y = points[i * 3 + 1] + thick + rise * Math.sin((Math.PI * at[i]) / L);
    path.push(...[points[i * 3] - cx, y, points[i * 3 + 2] - cz].map((v) => Math.round(v * 1000) / 1000));
  }
  return { type: "tube", x: cx, y: 0, z: cz, size: 1, rot: 0, path, thick };
}
