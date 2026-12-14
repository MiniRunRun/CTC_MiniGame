// Draws the near side first, colors it after (2026-12-15). Petals and leaves lie over one another, and a pattern or glass is
// worked out for every layer, also for those nobody sees: up to nine tenths of the work in the editor. With the depth laid
// down beforehand (the same mesh, material and shader, writing no color) only what is in front gets its color. The picture
// is the same. It costs the triangles once more, so only for parts with few of them and a costly surface.
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

const MOST_TRIANGLES = 150_000; // of all copies; above, the second drawing costs more than it saves
const WAIT = 20; // pictures a part is shown before it gets one: not while a screen is still coming in

type Mat = THREE.MeshPhysicalMaterial;
interface Own { first: THREE.Mesh; seen: number }

function worthIt(o: THREE.Mesh): boolean {
  const m = o.material as Mat, g = o.geometry;
  if (Array.isArray(o.material) || !m.isMeshStandardMaterial || m.transparent || !m.depthWrite || !m.colorWrite) return false;
  if (!(m.transmission > 0 || m.isMeshPhysicalMaterial || m.customProgramCacheKey().includes("field-"))) return false;
  const points = g.index?.count ?? g.getAttribute("position")?.count ?? 0;
  return points > 0 && (points / 3) * ((o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1) <= MOST_TRIANGLES;
}

function depthOf(o: THREE.Mesh): THREE.Mesh {
  const many = o as THREE.InstancedMesh, d = many.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, o.material, 0) : new THREE.Mesh(o.geometry, o.material);
  d.userData.depthFirst = true;
  d.frustumCulled = o.frustumCulled;
  d.matrixAutoUpdate = false; // it hangs on its part
  d.renderOrder = -1000;
  d.raycast = () => {};
  d.onBeforeRender = () => { (d.material as Mat).colorWrite = false; };
  d.onAfterRender = () => { (d.material as Mat).colorWrite = true; };
  return d;
}

/** In the editor. Not in Construct's row: smaller flowers there, some got slower by it. */
export function DepthFirst() {
  useFrame(({ scene }) => {
    const parts: THREE.Mesh[] = [];
    scene.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.depthFirst) parts.push(o as THREE.Mesh); });
    let added = false; // one a picture
    for (const o of parts) {
      const own = (o.userData.ownDepth ??= { first: null, seen: 0 }) as Own;
      const on = worthIt(o);
      if (!own.first) {
        if (!on || own.seen++ < WAIT || added) continue;
        o.add(own.first = depthOf(o));
        added = true;
      }
      const d = own.first;
      d.visible = on;
      if (!on) continue;
      d.geometry = o.geometry;
      d.material = o.material;
      d.layers.mask = o.layers.mask;
      if ((o as THREE.InstancedMesh).isInstancedMesh) {
        (d as THREE.InstancedMesh).instanceMatrix = (o as THREE.InstancedMesh).instanceMatrix;
        (d as THREE.InstancedMesh).count = (o as THREE.InstancedMesh).count;
      }
    }
  });
  return null;
}
