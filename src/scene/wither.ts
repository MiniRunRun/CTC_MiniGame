// Growing State wither (枯萎): turns a part from its own color to straw yellow, then dry brown, and duller.
// How withered: per copy from the instanced attribute "aWither" (each leaf / flower ages on its own day, set by
// Plant.tsx <Instances>), or for meshes drawn once (stem, roots) from the uniform uWither. The larger one wins.
// Works on MeshStandard / Physical / Matcap materials (natural, the drawn looks, pearl); Dream and Glitch
// ShaderMaterials are left as they are (their parts still shrink and droop). Leaf blades use leafDecay.ts instead
// (patchy yellowing, spots, holes), which turns this color change off with LD_DECAY.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";

/** 1 on the title only (owner, 2026-12-14: "on the cover what withers takes the colors of our interface; everywhere else the normal
 *  ones"): gray white, then a pale bluish gray, instead of straw, then brown ("no blue"). One value for all materials: only one screen is there at a time. */
export const WITHER_UI = { value: 0 };
/** #eeeff2, #8d929d and #c9cdd5, as light is counted in the shader. */
export const WITHER_UI_HEAD = /* glsl */ `
#ifndef WITHER_UI
#define WITHER_UI
uniform float uWitherUi;
const vec3 UI_PALE = vec3(0.855, 0.863, 0.888);
const vec3 UI_DARK = vec3(0.266, 0.287, 0.337);
const vec3 UI_MID = vec3(0.584, 0.61, 0.665);
#endif
`;

export interface WitherUniforms {
  uWither: { value: number };
}

const VERT_HEAD = /* glsl */ `
varying float vWither;
uniform float uWither;
#if defined(USE_INSTANCING) && !defined(ATTR_WITHER)
#define ATTR_WITHER
attribute float aWither;
#endif
`;
const VERT_MAIN = /* glsl */ `
#ifdef USE_INSTANCING
vWither = max(uWither, aWither);
#else
vWither = uWither;
#endif
`;
const FRAG_HEAD = /* glsl */ `
${WITHER_UI_HEAD}
varying float vWither;
`;
// Before <normal_fragment_begin>: diffuseColor is final (color, surface, looks are done), lighting not yet.
const FRAG_MAIN = /* glsl */ `
#ifndef LD_DECAY
if (vWither > 0.001) {
  float wY = smoothstep(0.0, 0.55, vWither);
  float wB = smoothstep(0.45, 1.0, vWither);
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 straw = mix(vec3(0.78, 0.66, 0.25), UI_PALE, uWitherUi) * (0.6 + 0.8 * lum);
  vec3 dry = mix(vec3(0.36, 0.26, 0.16), UI_MID, uWitherUi) * (0.7 + 0.6 * lum);
  vec3 c = mix(diffuseColor.rgb, straw, wY * 0.85);
  diffuseColor.rgb = mix(c, dry, wB);
}
#endif
`;

export function canWither(m: THREE.Material): boolean {
  return m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshMatcapMaterial;
}

export function applyWither(material: THREE.Material): WitherUniforms | null {
  if (!canWither(material)) return null;
  const u: WitherUniforms = { uWither: { value: 0 } };
  material.userData.wither = u;
  patchShader(material, "wither", (shader) => {
    shader.uniforms.uWither = u.uWither;
    shader.uniforms.uWitherUi = WITHER_UI;
    shader.vertexShader = (VERT_HEAD + shader.vertexShader).replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = (FRAG_HEAD + shader.fragmentShader).replace(
      "#include <normal_fragment_begin>",
      `${FRAG_MAIN}\n#include <normal_fragment_begin>`,
    );
  });
  return u;
}

/** Sets the whole-mesh wither (stem, roots) on every material of a part. */
export function setWither(materials: (THREE.Material | null)[], value: number) {
  for (const m of materials) {
    const u = m?.userData.wither as WitherUniforms | undefined;
    if (u) u.uWither.value = value;
  }
}
