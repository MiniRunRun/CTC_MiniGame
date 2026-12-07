// Fruit 果实: a lathe along +Y (base at the stalk, y = 0 → tip, y = size), and its husk 宿萼 (the calyx that stays on
// the fruit: a small cap, or a ribbed paper lantern that closes around it). Placement is in layout.ts.
import * as THREE from "three";
import type { FruitShape, FruitSpec } from "./spec";

/** Fruit radius at v (0 = stalk end, 1 = tip), as a fraction of fruit length, before Width. */
export function fruitRadius(shape: FruitShape, v: number): number {
  if (v <= 0 || v >= 1) return 0;
  switch (shape) {
    case "round": // a slightly flattened ball with a dimple at the stalk
      return 0.55 * Math.pow(Math.sin(Math.PI * v), 0.75);
    case "pepper": { // rounded shoulder near the stalk, gentle taper to a blunt, rounded tip
      const shoulder = Math.pow(Math.sin((Math.PI / 2) * Math.min(1, v / 0.28)), 0.55);
      const taper = 1 - 0.5 * Math.max(0, (v - 0.2) / 0.8);
      const tip = Math.sqrt(Math.min(1, (1 - v) / 0.1));
      return 0.19 * shoulder * taper * tip;
    }
    case "long": // even cylinder, rounded ends
      return 0.14 * Math.pow(Math.sin(Math.PI * v), 0.25);
  }
}

/** Sideways bend toward the tip (x offset at height fraction v), shared by fruit and husk so they stay together. */
function bend(spec: FruitSpec, v: number): number {
  return spec.curve * 0.35 * spec.size * v * v;
}

function radiusAt(spec: FruitSpec, v: number): number {
  return fruitRadius(spec.shape, v) * spec.width * spec.size;
}

export function buildFruitGeometry(spec: FruitSpec): THREE.BufferGeometry {
  const L = spec.size;
  const pts: THREE.Vector2[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    pts.push(new THREE.Vector2(Math.max(0.0001, radiusAt(spec, v)), v * L));
  }
  const g = new THREE.LatheGeometry(pts, 28);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) + bend(spec, pos.getY(i) / L));
  g.computeVertexNormals();
  return g;
}

/**
 * Husk: a 5-ribbed shell from the stalk down to `husk` of its length. It hugs the fruit (just outside it) and, for a
 * lantern, bulges out to a point 2.4 × the fruit length, so husk = 1 closes it and less leaves the bottom open.
 * Returns null when there is no husk.
 */
export function buildHuskGeometry(spec: FruitSpec): THREE.BufferGeometry | null {
  if (spec.husk <= 0.01) return null;
  const L = spec.size;
  const H = L * 2.4; // lantern length
  const maxR = Math.max(...Array.from({ length: 21 }, (_, i) => radiusAt(spec, i / 20)));
  const rows = 32, segs = 40;
  const positions: number[] = [];
  const along: number[] = [];
  const indices: number[] = [];
  for (let r = 0; r <= rows; r++) {
    const s = (r / rows) * spec.husk; // 0 stalk → husk
    const y = s * H - 0.02 * L;
    // widest above the middle, pointed tip; a short husk is only a cap that hugs the fruit (no lantern bulge)
    const lantern = maxR * 1.35 * Math.sin(Math.PI * Math.pow(s, 0.75)) * THREE.MathUtils.smoothstep(spec.husk, 0.25, 0.5);
    const hug = radiusAt(spec, Math.min(0.999, Math.max(0.001, y / L))) * 1.08 + 0.0015;
    const hugR = y < L ? hug : 0;
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const rib = 0.74 + 0.26 * Math.pow(Math.abs(Math.cos(2.5 * a)), 3); // 5 sharp ribs on the lantern; never dips into the fruit
      const rad = Math.max(lantern * rib, hugR);
      positions.push(Math.cos(a) * rad + bend(spec, y / L), y, Math.sin(a) * rad);
      along.push(s);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < segs; k++) {
      const a = r * (segs + 1) + k, b = a + segs + 1;
      indices.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("aAlong", new THREE.Float32BufferAttribute(along, 1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
