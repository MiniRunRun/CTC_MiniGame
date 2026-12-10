// Garden shapes 形体 (owner, 2026-12-09): white objects placed in the bed for vines to climb (VineView.tsx, vine.ts).
// Each type is one shared geometry, 1 m across and standing on y = 0; a prop is that geometry placed, scaled and turned.
import * as THREE from "three";

export type PropType = "sphere" | "box" | "cylinder" | "cone" | "torus" | "arch" | "wall";
export const PROP_TYPES: { id: PropType; label: string }[] = [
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
}

const GEO = new Map<PropType, THREE.BufferGeometry>();
export function propGeometry(type: PropType): THREE.BufferGeometry {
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
    const m = new THREE.Mesh(propGeometry(p.type));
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
    const cy = p.y + p.size * 0.5, reach2 = (p.size * 0.8) ** 2;
    let n = 0;
    for (let i = 0; i < stroke.length; i += 6) if ((stroke[i] - p.x) ** 2 + (stroke[i + 1] - cy) ** 2 + (stroke[i + 2] - p.z) ** 2 <= reach2) n++;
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
