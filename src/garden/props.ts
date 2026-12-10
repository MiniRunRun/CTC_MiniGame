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
