// One plant's row in a garden batch's plant texture (batchPatch.ts reads it; gardenBatch.ts and stemBatch.ts write it).
import * as THREE from "three";

/** What every batched copy needs of its plant, read every frame. */
export interface BatchedPlant {
  /** Its world matrix is the plant's space. */
  marker: THREE.Object3D;
  clock: { rate: number; offset: number };
  dissolve: number;
  fade?: { value: number } | null;
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

/** Drawn at all: the marker and every parent visible. */
function shown(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

/** Texels per plant row: 4 matrix columns, then (rate, offset, dissolve, look fade). */
export const PLANT_ROW = 5;
/** Sets one number; true if it is another than before (the texture is sent to the card only then). */
export function put(data: Float32Array, i: number, v: number): boolean {
  const f = Math.fround(v);
  if (data[i] === f) return false;
  data[i] = f;
  return true;
}
/** Writes a plant's row of a plant texture at float `o`; true if anything in it changed. */
export function writePlantRow(data: Float32Array, o: number, s: BatchedPlant): boolean {
  let moved = false;
  s.marker.updateWorldMatrix(true, false);
  const e = (shown(s.marker) ? s.marker.matrixWorld : ZERO).elements;
  for (let c = 0; c < 16; c++) moved = put(data, o + c, e[c]) || moved;
  moved = put(data, o + 16, s.clock.rate) || moved;
  moved = put(data, o + 17, s.clock.offset) || moved;
  moved = put(data, o + 18, s.dissolve) || moved;
  return put(data, o + 19, s.fade?.value ?? 0) || moved;
}
