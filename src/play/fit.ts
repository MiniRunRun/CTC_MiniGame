import * as THREE from "three";

const box = new THREE.Box3(), inv = new THREE.Matrix4(), to = new THREE.Matrix4();
/** How much room a drawn plant takes, in `root`'s own measure: highest and lowest point, and the farthest it reaches from
 *  its upright axis. Null while nothing is drawn yet. */
export function roomOf(root: THREE.Object3D): { top: number; bottom: number; side: number } | null {
  root.updateWorldMatrix(true, true);
  inv.copy(root.matrixWorld).invert();
  let top = -Infinity, bottom = Infinity, side = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh & THREE.InstancedMesh;
    if (!m.isMesh || !m.visible || !m.geometry) return;
    if (m.isInstancedMesh) { if (!m.count) return; if (!m.boundingBox) m.computeBoundingBox(); box.copy(m.boundingBox!); }
    else { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.copy(m.geometry.boundingBox!); }
    if (box.isEmpty()) return;
    box.applyMatrix4(to.multiplyMatrices(inv, m.matrixWorld));
    top = Math.max(top, box.max.y); bottom = Math.min(bottom, box.min.y);
    side = Math.max(side, -box.min.x, box.max.x, -box.min.z, box.max.z);
  });
  return top > bottom ? { top, bottom, side } : null;
}
