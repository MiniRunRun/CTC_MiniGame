// Coarse copies of a part's mesh for the garden's level of detail (scene/gardenBatch.ts): vertex clustering. The
// mesh's bounding box is cut into a grid of `cells` along its longest side; every vertex in a cell becomes the
// cell's first vertex, and triangles whose corners land in fewer than three cells drop out. O(n), keeps every vertex
// attribute (colors, aAlong, aPiece …, so the same materials and shader patches work) and the material groups. Rough
// up close, which is why it is only drawn where the part is small on screen.
import * as THREE from "three";

export function decimate(src: THREE.BufferGeometry, cells: number): THREE.BufferGeometry {
  const pos = src.getAttribute("position");
  if (!pos) return src;
  const n = pos.count;
  if (!src.boundingBox) src.computeBoundingBox();
  const box = src.boundingBox!;
  const size = box.getSize(new THREE.Vector3());
  const step = Math.max(size.x, size.y, size.z, 1e-6) / cells;
  const nx = Math.max(1, Math.ceil(size.x / step) + 1), ny = Math.max(1, Math.ceil(size.y / step) + 1);
  // cell of every vertex → the kept vertex standing for it
  const keep = new Map<number, number>();
  const remap = new Int32Array(n);
  const kept: number[] = [];
  for (let i = 0; i < n; i++) {
    const cx = Math.floor((pos.getX(i) - box.min.x) / step);
    const cy = Math.floor((pos.getY(i) - box.min.y) / step);
    const cz = Math.floor((pos.getZ(i) - box.min.z) / step);
    const key = cx + nx * (cy + ny * cz);
    let k = keep.get(key);
    if (k === undefined) { k = kept.length; keep.set(key, k); kept.push(i); }
    remap[i] = k;
  }
  const index = src.index;
  const corner = (t: number) => (index ? index.getX(t) : t);
  const triCount = (index ? index.count : n) / 3;
  const out = new THREE.BufferGeometry();
  const groups = src.groups.length ? src.groups : [{ start: 0, count: triCount * 3, materialIndex: 0 }];
  const tris: number[] = [];
  for (const g of groups) {
    const start = tris.length;
    for (let t = g.start / 3; t < (g.start + g.count) / 3; t++) {
      const a = remap[corner(t * 3)], b = remap[corner(t * 3 + 1)], c = remap[corner(t * 3 + 2)];
      if (a !== b && b !== c && a !== c) tris.push(a, b, c);
    }
    if (src.groups.length) out.addGroup(start, tris.length - start, g.materialIndex);
  }
  for (const [name, attr] of Object.entries(src.attributes)) {
    const a = attr as THREE.BufferAttribute & { isInterleavedBufferAttribute?: boolean }; // getComponent reads both
    const w = a.itemSize;
    const Arr = (a.isInterleavedBufferAttribute ? Float32Array : a.array.constructor) as Float32ArrayConstructor;
    const arr = new Arr(kept.length * w);
    for (let k = 0; k < kept.length; k++) for (let j = 0; j < w; j++) arr[k * w + j] = a.getComponent(kept[k], j);
    out.setAttribute(name, new THREE.BufferAttribute(arr, w, a.normalized));
  }
  out.setIndex(tris);
  out.userData = { ...src.userData };
  out.boundingBox = box.clone();
  out.computeBoundingSphere();
  return out;
}

/** Triangles in a geometry. */
export const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute("position")?.count ?? 0) / 3;

/** A copy with about `fraction` of the triangles: the grid made finer or coarser until it lands near it (a few O(n)
 *  passes; built once per shared mesh). */
export function decimateTo(src: THREE.BufferGeometry, fraction: number): THREE.BufferGeometry {
  const want = triangles(src) * fraction;
  let lo = 4, hi = 256, best: THREE.BufferGeometry | null = null;
  for (let pass = 0; pass < 7; pass++) {
    const cells = Math.round((lo + hi) / 2);
    const g = decimate(src, cells);
    const t = triangles(g);
    if (!best || Math.abs(t - want) < Math.abs(triangles(best) - want)) { best?.dispose(); best = g; } else g.dispose();
    if (t > want * 1.15) hi = cells; else if (t < want * 0.85) lo = cells; else break;
  }
  return best!;
}
