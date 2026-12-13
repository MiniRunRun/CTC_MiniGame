// Scatter death 飘散, dissolve 消散 (after Codrops "Still" and teamLab "Flowers and People", where a flower falls
// apart at its fullest). Two sources, the larger wins:
//   petals   a petal the wind has taken crumbles while it drifts: per copy from the instanced attribute "aGone"
//            (assemble.ts flyPetal) — integer part = the petal's own seed, fraction = 0 whole → 1 gone
//   plant    the rest of the plant (flower heads, sepals, buds, leaves, fruit, stem, roots) dissolves where it
//            stands as the decline goes on: uniform uDsAll (Grower.dissolve, 0 → 1), as a wave from the top down —
//            each copy by its height on the plant (instance position), the stem / roots per vertex, so the stem
//            frays from the tip toward the ground
//   where    noise in the part's own rest shape (two octaves); blades fray from the rim and tip inward
//   edge     a thin pale, faintly glowing rim along the breaking edge, like dust catching the light
// Shadows dissolve too: material.userData.dsDepth is a depth material with the same holes (Plant.tsx sets it as
// the mesh's customDepthMaterial). Works on MeshStandard / Physical (rim color + glow), Matcap and our
// ShaderMaterials (holes only).
import * as THREE from "three";
import { ALONG, HASH, NOISE } from "./glsl";
import { patchShader } from "./shaderPatch";

export interface DissolveUniforms {
  uDsAll: { value: number }; // whole plant 0 → 1
  /** Plant height (m): the wave runs from here down to the ground. Negative (a vine that leaves, vineLayout.ts): −(stem
   *  ring rows) — the stem goes from its root to its tip, and every copy only by its own aGone. */
  uDsTop: { value: number };
}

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
uniform float uDsSize, uDsAll, uDsTop;
varying float vDsGone;
varying float vDsRim;
varying vec3 vDsP;
`;
// After <begin_vertex>: uses the rest `position`, so the holes stay put on the part while it bends and tumbles.
const VERT_MAIN = /* glsl */ `
{
  #ifdef USE_INSTANCING
    float dsSeed = floor(aGone);
    float dsOwn = aGone - dsSeed;
    #ifdef FZ_RIG
      dsOwn = max(dsOwn, fzGone); // fused whole flower: each petal's own dissolve (fusedRig.ts)
    #endif
    vec3 dsAt = instanceMatrix[3].xyz;
    if (dsSeed == 0.0) dsSeed = floor(fract(sin(dot(dsAt, vec3(12.99, 78.23, 37.72))) * 43758.55) * 997.0);
    float dsH = dsAt.y;
  #else
    float dsSeed = 0.0;
    float dsOwn = 0.0;
    float dsH = position.y;
  #endif
  // Whole plant: a wave from the top down (top starts first, the ground last; all gone at uDsAll = 1).
  float dsHn = clamp(dsH / max(uDsTop, 0.01), 0.0, 1.0);
  if (uDsTop < 0.0) {
    #if defined(USE_INSTANCING)
      dsHn = -99.0;
    #elif defined(ST_ROWS)
      dsHn = 1.0 - clamp(stRow / -uDsTop, 0.0, 1.0);
    #else
      dsHn = 1.0;
    #endif
  }
  float dsAll = clamp(uDsAll * 1.8 - (1.0 - dsHn) * 0.8, 0.0, 1.0);
  vDsGone = max(dsOwn, dsAll);
  #ifdef DS_BLADE
    float dsGrain = 9.0;
  #else
    float dsGrain = 20.0; // stems, heads, fruit: finer crumbs
  #endif
  vDsP = position / uDsSize * dsGrain + vec3(dsSeed * 1.731, dsSeed * 0.917, dsSeed * 2.113);
  #ifdef DS_BLADE
    vDsRim = max(abs(aAcross - 0.5) * 2.0, aAlong); // 0 middle of the base → 1 at the rim and tip
  #else
    vDsRim = 0.5;
  #endif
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

function patch(material: THREE.Material, u: DissolveUniforms & { uDsSize: { value: number } }, blade: boolean) {
  patchShader(material, `dissolve${blade ? "-b" : ""}`, (shader) => {
    Object.assign(shader.uniforms, u);
    const def = blade ? "#define DS_BLADE\n" : "";
    shader.vertexShader = (def + VERT_HEAD + shader.vertexShader).replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    let f = FRAG_HEAD + shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m}\n${FRAG_START}`);
    if (f.includes("#include <normal_fragment_begin>")) {
      const glow = f.includes("totalEmissiveRadiance") ? "#define DS_GLOW\n" : "";
      f = f.replace("#include <normal_fragment_begin>", `${glow}${FRAG_COLOR}\n#include <normal_fragment_begin>`);
    }
    shader.fragmentShader = f;
  });
}

/**
 * Lets a part dissolve (Growing State). `length` = the part's length (noise grain is measured in part lengths);
 * `blade` = thin sheet (frays from the rim). Returns the shared uniforms (also on material.userData.dissolve) and
 * creates material.userData.dsDepth, a depth material with the same holes for the shadow pass.
 */
export function applyDissolve(material: THREE.Material, length: number, blade: boolean, shared?: DissolveUniforms): DissolveUniforms {
  const u = { ...(shared ?? { uDsAll: { value: 0 }, uDsTop: { value: 1 } }), uDsSize: { value: Math.max(length, 0.001) } };
  material.userData.dissolve = u;
  patch(material, u, blade);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: material.side });
  patch(depth, u, blade);
  material.userData.dsDepth = depth;
  return u;
}

/** Sets the whole-plant dissolve on a part's materials. */
export function setDissolve(materials: (THREE.Material | null | undefined)[], all: number, top: number) {
  for (const m of materials) {
    const u = m?.userData.dissolve as DissolveUniforms | undefined;
    if (!u) continue;
    u.uDsAll.value = all;
    u.uDsTop.value = top;
  }
}
