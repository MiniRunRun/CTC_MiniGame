// Leaves (叶): preset outlines. Placement on the stem is in layout.ts.
//   succulent 肉质 = a thick, puffed leaf: two bulging faces closed at the edge (Crassulaceae, orchids)
//   compound 复叶  = a pinnate frond: pairs of small leaflets along a thin midrib (ferns)
//   frond 棕榈羽叶 = a palm / cycad leaf: bare stalk (petiole), then many long narrow leaflets in a V along the rachis
//   fern 蕨叶      = a tree-fern frond: twice cut (bipinnate), lobed pinnae along the rachis, lacy, arching flat
//   paddle 桨叶    = a banana / bird-of-paradise leaf: long stalk, then a broad oblong blade with a blunt tip
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { LeafShape, LeafSpec } from "./spec";
import { buildBlade, DRAWN_ROWS } from "./blade";
import { profileAt } from "./profile";

// The blade is built flat: its arch, droop, fold, twist … are the leaf pose (leafPose.ts), bent per leaf in the
// shader (scene/leafPose.ts). The old fixed droop (−0.3 as a shear) is gone.
const CURVATURE = 0;

/** Half-width of the leaf at v (0 = base, 1 = tip), as a fraction of leaf length. */
/**
 * The leaf's outline without its teeth. Anything that follows the width (cup, ruffle, rolls, veins) uses this one: with
 * the toothed width every row of the mesh jumped at a tooth, which folded the whole leaf into steps beside each tooth.
 */
export function leafOutline(shape: LeafShape, v: number, drawn: number[]): number {
  return shape === "serrated" ? 0.21 * Math.pow(4 * v * (1 - v), 0.6) : leafWidth(shape, v, drawn);
}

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
    case "frond": {
      // outline of the leaflets' reach (thumbnails, drawing pads): nothing on the stalk, widest in the middle
      const u = (v - FROND_STALK) / (1 - FROND_STALK);
      return u <= 0 ? 0.01 : 0.28 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.7);
    }
    case "fern": {
      // outline of the pinnae's reach: a short stalk, widest a third of the way, tapering to a long point
      const u = (v - FERN_STALK) / (1 - FERN_STALK);
      return u <= 0 ? 0.01 : 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.65)), 0.8);
    }
    case "paddle": {
      // a stalk (petiole) ~ a quarter of the length, then an oblong blade: straight sides, blunt rounded tip
      const u = (v - PADDLE_STALK) / (1 - PADDLE_STALK);
      if (u <= 0) return 0.012;
      return Math.max(0.012, 0.17 * Math.pow(Math.min(1, u / 0.12), 0.6) * Math.pow(Math.max(0, 1 - Math.pow(u, 5)), 0.45));
    }
    case "drawn":
      return profileAt(drawn, v);
  }
}

/** Share of a frond / paddle leaf that is bare stalk (petiole). */
const FROND_STALK = 0.2;
const PADDLE_STALK = 0.24;
const FERN_STALK = 0.12;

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

/**
 * Palm / cycad frond: a stalk, then a tapering rachis with many long, narrow leaflets. The leaflets rise from the rachis
 * into a V (the frond's halves lift like a shallow gutter) and point forward; longest in the middle of the frond.
 * Kept light for the garden: each leaflet is a thin strip of a few rows (26 pairs × 24 triangles at full detail; 20
 * pairs × 16 in the garden, ≈ 670 triangles), all merged into one geometry that every frond copy shares.
 */
function frond(spec: LeafSpec): THREE.BufferGeometry {
  const L = spec.size;
  const c = colors(spec);
  // the rachis: a slim strip, a little wider at the stalk
  const parts: THREE.BufferGeometry[] = [buildBlade({ length: L, halfWidth: (v) => 0.014 * (1 - 0.6 * v), rows: 16, cols: 2, detail: spec.detail, ...c })];
  // fewer pairs at garden detail (0.5 → 20 pairs): a frond there is a few dozen pixels
  const pairs = Math.round(26 * (0.55 + 0.45 * Math.min(1, spec.detail ?? 1)));
  const leaflet = (len: number) => buildBlade({
    length: len,
    halfWidth: (w) => 0.075 * Math.pow(Math.sin(Math.PI * Math.pow(w, 0.6)), 0.6), // long and narrow, pointed
    rows: 6,
    cols: 2,
    detail: spec.detail,
    curvature: -0.35, // each leaflet arches down a little toward its tip
    ...c,
  });
  for (let i = 0; i < pairs; i++) {
    const s = i / (pairs - 1);
    const v = FROND_STALK + (1 - FROND_STALK) * (0.02 + 0.96 * s);
    const len = L * 0.36 * (0.35 + 0.65 * Math.sin(Math.PI * (0.15 + 0.8 * s)));
    for (const side of [1, -1]) {
      const g = leaflet(len);
      // forward-out at ~50° from the rachis (closer toward the tip), then lifted into the V
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(-side * (1.0 - 0.35 * s)));
      g.applyMatrix4(new THREE.Matrix4().makeRotationX(side * 0.42));
      g.translate(v * L, 0, 0);
      parts.push(g);
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  const pos = g.getAttribute("position");
  const along = g.getAttribute("aAlong");
  for (let i = 0; i < pos.count; i++) along.setX(i, THREE.MathUtils.clamp(pos.getX(i) / L, 0, 1));
  return g;
}

/**
 * Tree-fern frond (2026-12-11, was a palm frond with curled tips): a stalk, then a rachis with pairs of pinnae set
 * almost square to it and lying nearly flat; each pinna is itself cut into rounded lobes (pinnules), so the frond
 * reads lacy, twice cut. The lobes are in the pinna's outline (no separate pinnules), so it stays fairly light:
 * ≈ 1 500 triangles at garden detail (13 pairs, 2 rows per lobe), twice a palm frond.
 */
function fern(spec: LeafSpec): THREE.BufferGeometry {
  const L = spec.size;
  const c = colors(spec);
  const parts: THREE.BufferGeometry[] = [buildBlade({ length: L, halfWidth: (v) => 0.012 * (1 - 0.7 * v), rows: 16, cols: 2, detail: spec.detail, ...c })];
  const pairs = Math.round(22 * (0.2 + 0.8 * Math.min(1, spec.detail ?? 1)));
  const LOBES = 7;
  const pinna = (len: number) => buildBlade({
    length: len,
    // tapering pinna whose edge swells and pinches LOBES times: rounded pinnules down both sides
    halfWidth: (w) => 0.13 * Math.pow(Math.max(0, 1 - w), 0.7) * Math.min(1, w * 8) * (0.35 + 0.65 * Math.pow(Math.abs(Math.sin(Math.PI * LOBES * w)), 0.6)),
    rows: 4 * LOBES,
    cols: 2,
    detail: spec.detail,
    curvature: -0.2,
    ...c,
  });
  for (let i = 0; i < pairs; i++) {
    const s = i / (pairs - 1);
    const v = FERN_STALK + (1 - FERN_STALK) * (0.02 + 0.95 * s);
    // longest a third of the way up, short at the base, tapering to the tip
    const len = L * 0.32 * (0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, 0.12 + 1.15 * Math.pow(s, 0.85))) * (1 - 0.6 * s));
    if (len < L * 0.02) continue;
    for (const side of [1, -1]) {
      const g = pinna(len);
      g.applyMatrix4(new THREE.Matrix4().makeRotationY(-side * (1.35 - 0.45 * s))); // nearly square, closer at the tip
      g.applyMatrix4(new THREE.Matrix4().makeRotationX(side * 0.12)); // almost flat
      g.translate(v * L, 0, 0);
      parts.push(g);
    }
  }
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  const pos = g.getAttribute("position");
  const along = g.getAttribute("aAlong");
  for (let i = 0; i < pos.count; i++) along.setX(i, THREE.MathUtils.clamp(pos.getX(i) / L, 0, 1));
  return g;
}

export function buildLeafGeometry(spec: LeafSpec): THREE.BufferGeometry {
  if (spec.shape === "fern") return fern(spec);
  if (spec.shape === "succulent") return succulent(spec);
  if (spec.shape === "compound") return compound(spec);
  if (spec.shape === "frond") return frond(spec);
  return buildBlade({
    length: spec.size,
    halfWidth: (v) => leafWidth(spec.shape, v, spec.drawn),
    outline: spec.shape === "serrated" ? (v) => leafOutline("serrated", v, spec.drawn) : undefined,
    // enough rows to show each serration / drawn detail
    rows: spec.shape === "serrated" ? 88 : spec.shape === "drawn" ? DRAWN_ROWS : 48, // enough to show a hooked tip
    cols: spec.shape === "paddle" ? 16 : 14,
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
  if (spec.shape === "frond") return 0.3;
  let m = 0;
  for (let i = 0; i <= 40; i++) m = Math.max(m, leafWidth(spec.shape, i / 40, spec.drawn));
  return m;
}
