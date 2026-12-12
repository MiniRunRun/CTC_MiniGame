// Sepals (萼片). Small green blades under the petals. (Buds: plant/bud.ts.)
import * as THREE from "three";
import type { BudShape, SepalShape, SepalSpec } from "./spec";
import { buildBlade, DRAWN_ROWS } from "./blade";
import { profileAt } from "./profile";

/** Sepal length relative to petal size. */
export const SEPAL_RATIO = 0.45;

export function sepalWidth(shape: SepalShape, v: number, drawn: number[]): number {
  switch (shape) {
    case "pointed":
      return 0.18 * Math.pow(Math.sin(Math.PI * Math.pow(v, 1.5)), 0.9);
    case "round":
      return 0.3 * Math.pow(Math.sin(Math.PI * v), 0.55);
    case "narrow":
      return 0.07 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 0.8);
    case "drawn":
      return profileAt(drawn, v);
  }
}

export function buildSepalGeometry(spec: SepalSpec, petalSize: number): THREE.BufferGeometry {
  const color = new THREE.Color(spec.color);
  return buildBlade({
    length: petalSize * SEPAL_RATIO,
    halfWidth: (v) => sepalWidth(spec.shape, v, spec.drawnSepal),
    rows: spec.shape === "drawn" ? DRAWN_ROWS : 22,
    cols: 10,
    detail: spec.detail,
    curvature: -0.15,
    cup: 0.1,
    baseColor: color.clone().multiplyScalar(0.85),
    tipColor: color,
  });
}

/** Drawn bud outline at height fraction y, as a fraction of bud height (the drawing pad; buds: plant/bud.ts). */
export function budWidth(_shape: BudShape, y: number, drawn: number[]): number {
  return profileAt(drawn, y);
}
