// Scatter death 飘散, dissolve 消散: a petal the wind has taken crumbles away while it drifts (after Codrops "Still"
// and teamLab "Flowers and People", where a flower falls apart at its fullest). Per copy from the instanced
// attribute "aGone" (assemble.ts flyPetal): integer part = the petal's own seed (so every petal breaks differently
// and its pattern doesn't crawl while it flies), fraction = 0 whole → 1 gone.
//   where   noise in the petal's own rest shape (two octaves) plus how close to the rim / tip it is, so it frays
//           from the edge inward and the last bits left are near its base
//   edge    a thin pale, faintly glowing rim along the breaking edge, like dust catching the light
// Works on MeshStandard / Physical (rim color + glow), Matcap and our ShaderMaterials (holes only).
import type * as THREE from "three";
import { ALONG, HASH, NOISE } from "./glsl";
import { patchShader } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
#if defined(USE_INSTANCING) && !defined(ATTR_GONE)
#define ATTR_GONE
attribute float aGone;
#endif
uniform float uDsSize;
varying float vDsGone;
varying float vDsRim;
varying vec3 vDsP;
`;
// After <begin_vertex>: uses the rest `position`, so the holes stay put on the petal while it bends and tumbles.
const VERT_MAIN = /* glsl */ `
{
  #ifdef USE_INSTANCING
    float dsSeed = floor(aGone);
    vDsGone = aGone - dsSeed;
  #else
    float dsSeed = 0.0;
    vDsGone = 0.0;
  #endif
  vDsP = position / uDsSize * 9.0 + vec3(dsSeed * 1.731, dsSeed * 0.917, dsSeed * 2.113);
  vDsRim = max(abs(aAcross - 0.5) * 2.0, aAlong); // 0 middle of the base → 1 at the rim and tip
}
`;
const FRAG_HEAD = /* glsl */ `
${HASH}
${NOISE}
varying float vDsGone;
varying float vDsRim;
varying vec3 vDsP;
float dsEdge;
`;
// First thing in main(): cut the holes.
const FRAG_START = /* glsl */ `
  dsEdge = 0.0;
  if (vDsGone > 0.0) {
    float dsN = noise3(vDsP) * 0.6 + noise3(vDsP * 3.1 + 7.0) * 0.4;
    float dsT = dsN * 0.6 + vDsRim * 0.4;
    float dsCut = vDsGone * 1.15;
    if (dsT < dsCut) discard;
    dsEdge = 1.0 - smoothstep(0.0, 0.07, dsT - dsCut);
  }
`;
// Before <normal_fragment_begin> (MeshStandard): the breaking edge goes pale and glows a little.
const FRAG_COLOR = /* glsl */ `
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.96, 0.9), dsEdge * 0.6);
#ifdef DS_GLOW
totalEmissiveRadiance += vec3(1.0, 0.92, 0.8) * dsEdge * 0.2;
#endif
`;

/** Lets blown petals dissolve. `length` = the petal's length (noise grain is measured in petal lengths). */
export function applyDissolve(material: THREE.Material, length: number) {
  patchShader(material, "dissolve", (shader) => {
    shader.uniforms.uDsSize = { value: Math.max(length, 0.001) };
    shader.vertexShader = (VERT_HEAD + shader.vertexShader).replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    let f = FRAG_HEAD + shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m}\n${FRAG_START}`);
    if (f.includes("#include <normal_fragment_begin>")) {
      const glow = f.includes("totalEmissiveRadiance") ? "#define DS_GLOW\n" : "";
      f = f.replace("#include <normal_fragment_begin>", `${glow}${FRAG_COLOR}\n#include <normal_fragment_begin>`);
    }
    shader.fragmentShader = f;
  });
}
