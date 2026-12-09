// Leaves (叶): preset outlines. Placement on the stem is in layout.ts.
//   succulent 肉质 = a thick, puffed leaf: two bulging faces closed at the edge (Crassulaceae, orchids)
//   compound 复叶  = a pinnate frond: pairs of small leaflets along a thin midrib (ferns)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LeafShape, LeafSpec } from "./spec";
import { buildBlade, DRAWN_ROWS } from "./blade";
import { profileAt } from "./profile";

// The blade is built flat: its arch, droop, fold, twist … are the leaf pose (leafPose.ts), bent per leaf in the
// shader (scene/leafPose.ts). The old fixed droop (−0.3 as a shear) is gone.
const CURVATURE = 0;

/** Half-width of the leaf at v (0 = base, 1 = tip), as a fraction of leaf length. */
export function leafWidth(shape: LeafShape, v: number, drawn: number[]): number {
  const ellipse = Math.pow(4 * v * (1 - v), 0.6); // rounded both ends
  switch (shape) {
    case "heart":
      // Widest near the base, pointed tip. The lobes are pulled back past the base by lengthShift below.
      return 0.4 * Math.pow(Math.sin(Math.PI * (0.25 + 0.75 * v)), 0.7);
    case "oval":
      return 0.22 * ellipse;
    case "slender":
      return 0.07 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8);
    case "serrated": {
      const tooth = (v * 11) % 1; // sawtooth: each tooth widens then snaps back
      return 0.21 * ellipse * (0.86 + 0.2 * tooth);
    }
    case "succulent":
      return 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.75)), 0.6); // fat, pointed tip
    case "compound":
      return 0.26 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.7)), 0.8); // outline of the whole frond
    case "drawn":
      return profileAt(drawn, v);
  }
}

function colors(spec: LeafSpec) {
  const color = new THREE.Color(spec.color);
  return { baseColor: color.clone().multiplyScalar(0.8), tipColor: color };
}

/** Thick leaf: a bulging front face + a flatter back face, meeting at the edge. */
function succulent(spec: LeafSpec): THREE.BufferGeometry {
  const o = { length: spec.size, halfWidth: (v: number) => leafWidth("succulent", v, spec.drawn), rows: 32, detail: spec.detail, ...colors(spec) };
  const front = buildBlade({ ...o, puff: 0.85 });
  const back = buildBlade({ ...o, puff: -0.45, flip: true });
  const g = mergeGeometries([front, back])!;
  front.dispose();
  back.dispose();
  return g;
}

/** Pinnate frond: a thin midrib with pairs of leaflets, shorter toward the tip. */
function compound(spec: LeafSpec): THREE.BufferGeometry {
  const L = spec.size;
  const c = colors(spec);
  const droop = (v: number) => CURVATURE * 0.6 * L * v * v; // same bend as buildBlade, so leaflets sit on the midrib
  const parts: THREE.BufferGeometry[] = [buildBlade({ length: L, halfWidth: () => 0.012, rows: 24, cols: 2, curvature: CURVATURE, detail: spec.detail, ...c })];
  const pairs = 9;
  for (let i = 0; i < pairs; i++) {
    const v = 0.1 + 0.85 * (i / (pairs - 1));
    const len = L * 0.3 * (1 - 0.65 * v);
    for (const side of [1, -1]) {
      const leaflet = buildBlade({
        length: len,
        halfWidth: (w) => 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(w, 0.8)), 0.7),
        rows: 10,
        cols: 6,
        detail: spec.detail,
        curvature: -0.15, // leaflets keep a slight droop of their own; the frond's pose bends the midrib
        cup: 0.05,
        ...c,
      });
      // Leaflets point forward-out at ~55° from the midrib, on both sides.
      leaflet.applyMatrix4(new THREE.Matrix4().makeRotationY(-side * 0.95));
      leaflet.translate(v * L, droop(v), 0);
      parts.push(leaflet);
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  // aAlong = position along the whole frond, so color ramps run base → tip across all leaflets.
  const pos = g.getAttribute("position");
  const along = g.getAttribute("aAlong");
  for (let i = 0; i < pos.count; i++) along.setX(i, THREE.MathUtils.clamp(pos.getX(i) / L, 0, 1));
  return g;
}

export function buildLeafGeometry(spec: LeafSpec): THREE.BufferGeometry {
  if (spec.shape === "succulent") return succulent(spec);
  if (spec.shape === "compound") return compound(spec);
  return buildBlade({
    length: spec.size,
    halfWidth: (v) => leafWidth(spec.shape, v, spec.drawn),
    // enough rows to show each serration / drawn detail
    rows: spec.shape === "serrated" ? 88 : spec.shape === "drawn" ? DRAWN_ROWS : 48, // enough to show a hooked tip
    cols: 14,
    detail: spec.detail,
    curvature: CURVATURE,
    cup: 0.08,
    lengthShift: spec.shape === "heart" ? (u, v) => -0.18 * u * u * Math.pow(1 - v, 3) : undefined,
    ...colors(spec),
  });
}

/** Widest half-width of the leaf (fraction of its length): the pose measures margins (roll, wave) against it. */
export function leafMaxHalf(spec: LeafSpec): number {
  if (spec.shape === "compound") return 0.3; // leaflets reach ~0.3 of the frond's length out from the midrib
  let m = 0;
  for (let i = 0; i <= 40; i++) m = Math.max(m, leafWidth(spec.shape, i / 40, spec.drawn));
  return m;
}
