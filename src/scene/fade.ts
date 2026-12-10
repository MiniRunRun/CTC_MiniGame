// Look cross-fade (garden, 2026-12-10, bloom-only styling: garden/bloomStyle.ts). When a plant changes look (plain →
// its Styling as it starts to bloom, and back), both looks are drawn for a moment over the same geometry and each
// pixel shows one of them: a screen-space dither with complementary thresholds, so together they always cover the
// plant exactly (no see-through gap, no transparency sorting) and the shadows cross over the same way.
//   fade > 0   going out: the pixels whose hash is below `fade` are dropped (0 = whole, 1 = gone)
//   fade < 0   coming in: only the pixels whose hash is below −fade are drawn (−1 = whole)
//   fade = 0   normal
// Per plant: batched copies read it from the plant texture (batchPatch.ts, 4th texel .w); the meshes a plant draws
// itself (stem, roots) get a uniform holding the plant's fade object (applyFade).
import { createContext } from "react";
import type * as THREE from "three";
import { patchShader } from "./shaderPatch";

export interface Fade { value: number }
/** The plant's fade (garden only; null elsewhere). */
export const FadeContext = createContext<Fade | null>(null);

/** GLSL: drop this pixel for fade `f` (call first thing in main()). */
export const fadeDiscard = (f: string) => /* glsl */ `
  if (${f} != 0.0) {
    float fdN = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
    if (${f} > 0.0 ? fdN < ${f} : fdN >= -${f}) discard;
  }
`;

const MAIN = /void\s+main\s*\(\s*\)\s*\{/;
/** Lets a material a plant draws itself (not batched) fade with the plant. Call before it is first drawn. */
export function applyFade(material: THREE.Material, fade: Fade) {
  if (material.userData.fade) return;
  material.userData.fade = fade;
  patchShader(material, "fade", (shader) => {
    shader.uniforms.uFdAll = fade;
    shader.fragmentShader = "uniform float uFdAll;\n" + shader.fragmentShader.replace(MAIN, (m) => `${m}\n${fadeDiscard("uFdAll")}`);
  });
}
