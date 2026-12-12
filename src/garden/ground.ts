// The ground's height for code without the store (Shape tool phase 3, Mound, 2026-12-12): shapes standing on a
// mound (props.ts) and the shape effects. A copy of the field's height layer, kept in step by gardenStore. Imports
// nothing, so the vine worker (vine.ts → props.ts) can load it without the store; there it stays flat, which is right:
// the worker gets shapes already placed relative to their host (props.ts propsAround).
export const ground = { h: new Float32Array(64 * 64), n: 64, half: 4, any: false, v: 0 }; // v: bumped on each change
/** Ground height here (m), bilinear like envField.sampleField. */
export function groundAt(x: number, z: number): number {
  if (!ground.any) return 0;
  const { h, n, half } = ground;
  const fx = Math.max(0, Math.min(n - 1, ((x + half) / (2 * half)) * n - 0.5)), fz = Math.max(0, Math.min(n - 1, ((z + half) / (2 * half)) * n - 0.5));
  const i = Math.min(n - 2, Math.floor(fx)), j = Math.min(n - 2, Math.floor(fz)), tx = fx - i, tz = fz - j;
  const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}
