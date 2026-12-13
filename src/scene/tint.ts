// Per-copy colour (three's instance colour, multiplied into the material). One number carries two things
// (individual variation, 2026-12-10): its fraction is a brightness shift (−0.5 … 0.5, the Growing State's and each
// part's own), and its whole part a warm / cool step (−10 cool … 10 warm, the whole plant: layout.ts). Keeping it one
// number keeps the copy data and batching as they were.
import * as THREE from "three";

/** Brightness `b` and warm / cool `h` (−1 … 1) → the one number. */
export function packTint(b: number, h: number): number {
  return Math.max(-0.45, Math.min(0.45, b)) + Math.round(Math.max(-1, Math.min(1, h)) * 10);
}
/** The care tint as a colour (copyState.ts does the same in the shader). */
export function tintRGB(v: number, out: THREE.Color): THREE.Color {
  const k = Math.round(v), b = v - k, h = k / 10;
  return out.setRGB(1 + b + 0.1 * h, 1 + b * 0.9 + 0.015 * h, 1 + b * 0.6 - 0.13 * h);
}
