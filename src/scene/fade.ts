// Look change as a coating (garden, 2026-12-10, bloom-only styling: garden/bloomStyle.ts; owner: "从花开始蜕变 … 动态覆膜
// 的感觉", not pixel grain). When a plant changes look (plain → its Styling as it starts to bloom, and back), both
// looks are drawn for a moment over the same geometry and a front sweeps from the flower (the top of the plant) down
// to the ground: above the front the new look, below it the old one. The front wobbles a little and the new look
// carries a thin pearly film along it, so it reads as a skin spreading over the plant. Both views measure the same
// rest-shape height, so they always meet exactly (no gap, no transparency sorting); shadows follow the same way.
//   fade > 0   the look going out; fade < 0 the look coming in; fade = 0 normal. The size packs the plant's height
//              and the front's progress (encodeFade).
// Per plant: batched copies read it from the plant texture (batchPatch.ts, 4th texel .w); the meshes a plant draws
// itself (stem, roots) get a uniform holding the plant's fade object (applyFade).
import { createContext } from "react";
import type * as THREE from "three";
import { patchShader } from "./shaderPatch";

export interface Fade {
  /** What the shaders read: 0 = normal; during a change ±(2 × the plant's height in cm + progress), see encodeFade. */
  value: number;
  /** The plant's height (its own space), written by PlantView from its layout: where the front starts. */
  top?: number;
}
/** The plant's fade (garden only; null elsewhere). */
export const FadeContext = createContext<Fade | null>(null);
/** Packs the front's progress (0 – 1) and the plant's height (m) into one float, + going out / − coming in. */
export const encodeFade = (progress: number, height: number, out: boolean) =>
  (out ? 1 : -1) * (2 * Math.max(1, Math.round(height * 100)) + Math.max(1e-4, Math.min(1, progress)));

export const FADE_VERT_HEAD = /* glsl */ `varying float vFdY;\nvarying float vFdW;\n`;
/** GLSL (vertex): the drawn point's height above the ground (the world, y = 0) and a small wobble for the front, so it
 *  is right for every part however it is built (stems made in the shader, copies, sway). */
export const fadeVert = (at: string) => /* glsl */ `
  {
    #ifdef USE_INSTANCING
      vec3 fdP = (modelMatrix * instanceMatrix * vec4(${at}, 1.0)).xyz;
    #else
      vec3 fdP = (modelMatrix * vec4(${at}, 1.0)).xyz;
    #endif
    vFdY = fdP.y;
    vFdW = 0.035 * sin(fdP.x * 31.0 + fdP.z * 23.0) + 0.02 * sin(fdP.z * 57.0 - fdP.x * 13.0);
  }
`;
export const FADE_FRAG_HEAD = /* glsl */ `varying float vFdY;\nvarying float vFdW;\nfloat fdEdge;\nfloat fdC;\n`;
/** GLSL (fragment, first thing in main): unpack the fade, drop the side of the front this look doesn't own;
 *  fdC = how far down the plant (0 top … 1 ground), fdEdge = film strength. */
export const fadeDiscard = (f: string) => /* glsl */ `
  fdEdge = 0.0;
  if (${f} != 0.0) {
    float fdA = abs(${f});
    float fdH = floor(fdA * 0.5);
    float fdProg = fdA - fdH * 2.0;
    fdC = 1.0 - clamp(vFdY / max(fdH * 0.01, 0.01), 0.0, 1.0) + vFdW;
    float fdD = fdC - (fdProg * 1.3 - 0.1);
    if (${f} > 0.0 ? fdD < 0.0 : fdD >= 0.0) discard;
    if (${f} < 0.0) fdEdge = 1.0 - smoothstep(0.0, 0.09, -fdD);
  }
`;
/** GLSL (fragment, before <normal_fragment_begin>): the pearly film along the front, on the look coming in. */
export const FADE_FILM = /* glsl */ `
  if (fdEdge > 0.0) {
    vec3 fdFilm = 0.78 + 0.22 * cos(6.2831 * (fdC * 2.5 + vec3(0.0, 0.33, 0.67)));
    diffuseColor.rgb = mix(diffuseColor.rgb, fdFilm, fdEdge * 0.7);
    #ifdef FD_GLOW
    totalEmissiveRadiance += fdFilm * fdEdge * 0.35;
    #endif
  }
`;

const MAIN = /void\s+main\s*\(\s*\)\s*\{/;
/** Adds the front to a shader whose fragment reads the fade from `f` (a uniform or varying already declared). */
export function patchFadeShader(shader: { vertexShader: string; fragmentShader: string }, f: string) {
  // after the point is placed (stems built in the shader, sway …) where the shader has three's chunk; else the rest shape
  const v = shader.vertexShader;
  shader.vertexShader = FADE_VERT_HEAD + (v.includes("#include <project_vertex>")
    ? v.replace("#include <project_vertex>", `#include <project_vertex>\n${fadeVert("transformed")}`)
    : v.replace(MAIN, (m) => `${m}\n${fadeVert("position")}`));
  let fr = FADE_FRAG_HEAD + shader.fragmentShader.replace(MAIN, (m) => `${m}\n${fadeDiscard(f)}`);
  if (fr.includes("#include <normal_fragment_begin>")) {
    // declared (MeshStandard / Physical), not just named: another patch may mention it under its own #ifdef
    const glow = /vec3\s+totalEmissiveRadiance\b/.test(fr) ? "#define FD_GLOW\n" : "";
    fr = fr.replace("#include <normal_fragment_begin>", `${glow}${FADE_FILM}\n#include <normal_fragment_begin>`);
  }
  shader.fragmentShader = fr;
}

/** Lets a material a plant draws itself (not batched) fade with the plant. Call before it is first drawn. */
export function applyFade(material: THREE.Material, fade: Fade) {
  if (material.userData.fade) return;
  material.userData.fade = fade;
  patchShader(material, "fade", (shader) => {
    shader.uniforms.uFdAll = fade;
    shader.fragmentShader = "uniform float uFdAll;\n" + shader.fragmentShader;
    patchFadeShader(shader, "uFdAll");
  });
}
