// Petals (花瓣): preset outlines and how they are arranged in rings/layers.
import * as THREE from "three";
import type { PetalShape, PetalSpec } from "./spec";
import { buildBlade, DRAWN_ROWS, ring, type RingPlacement } from "./blade";
import { profileAt } from "./profile";

/** Half-width of the petal at v (0 = base, 1 = tip), as a fraction of petal length. */
export function petalWidth(shape: PetalShape, v: number, drawn: number[]): number {
  const s = Math.sin(Math.PI * v);
  switch (shape) {
    case "round":
      return 0.36 * Math.pow(s, 0.55); // steep at the tip → rounded end
    case "pointed":
      return 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.4)), 0.9); // finite slope at the tip → point
    case "wavy":
      return 0.33 * Math.pow(s, 0.55) * (1 + 0.1 * Math.sin(v * Math.PI * 6));
    case "drawn":
      return profileAt(drawn, v);
  }
}

export function buildPetalGeometry(spec: PetalSpec): THREE.BufferGeometry {
  const tip = new THREE.Color(spec.color);
  return buildBlade({
    length: spec.size,
    halfWidth: (v) => petalWidth(spec.shape, v, spec.drawn),
    rows: spec.shape === "drawn" ? DRAWN_ROWS : 48, // room for the margin waves (scene/bladeForm.ts)
    cols: 24, // the waves fade in from the margin over a few columns
    detail: spec.detail,
    curvature: spec.curvature,
    cup: spec.count === 1 ? 0.5 : 0.12, // a single petal is a spathe 佛焰苞: cupped so it wraps the center
    ripple: spec.shape === "wavy" ? 0.06 : 0,
    baseColor: tip.clone().lerp(new THREE.Color("#ffffff"), 0.5), // petals fade lighter toward the base
    tipColor: tip,
  });
}

/**
 * Where each petal goes. Layer 0 is the outer, largest ring; inner layers are smaller, more closed and rotated.
 * openness (0–1) closes the flower toward upright; used for younger flowers at the top of a spike.
 * Stacked (spec.stack): every layer is an identical copy, moved up (or down) by layerGap, like the stacked
 * copies in the Blender reference.
 */
export function petalPlacements(spec: PetalSpec, innerRadius: number, openness = 1): RingPlacement[] {
  const out = radialPlacements(spec, innerRadius, openness);
  return spec.symmetry === "bilateral" && spec.count > 1 ? bilateral(out) : out;
}

/**
 * Two-sided flower 两侧对称 (orchids): the first petal of the outer ring becomes a big lip 唇瓣 that hangs down; the
 * other petals get a little smaller and stand up more the farther they are from the lip.
 */
function bilateral(list: RingPlacement[]): RingPlacement[] {
  const DEG = Math.PI / 180;
  return list.map((r, i) => {
    if (i === 0) return { ...r, scale: r.scale * 1.55, tilt: r.tilt - 35 * DEG };
    const away = (1 - Math.cos(r.angle)) / 2; // 0 next to the lip → 1 opposite it
    return { ...r, scale: r.scale * (0.8 + 0.15 * away), tilt: r.tilt + 18 * away * DEG };
  });
}

function radialPlacements(spec: PetalSpec, innerRadius: number, openness: number): RingPlacement[] {
  const out: RingPlacement[] = [];
  const spread = 10 + (spec.spread - 10) * openness;
  if (spec.stack) {
    for (let layer = 0; layer < spec.layers; layer++) {
      out.push(...ring(spec.count, spread, innerRadius, { height: spec.layerGap * layer }));
    }
    return out;
  }
  for (let layer = 0; layer < spec.layers; layer++) {
    out.push(
      ...ring(spec.count, Math.max(5, spread - 18 * layer), innerRadius * (1 - 0.15 * layer), {
        offset: layer * 0.5,
        height: 0.003 * layer,
        scale: 1 - 0.2 * layer,
      }),
    );
  }
  return out;
}
