// Petal look 花瓣质感 (Natural on petals). A real petal is not an even sheet of plastic:
//   veins     many fine veins fan out from the base (no midrib, unlike a leaf), splitting toward the tip; they are a
//             little paler and sunk into the surface
//   thin edge the blade gets thinner toward its rim and tip: paler there and more light comes through
//   light     petals are only a few cells thick, so light from behind passes through, saturated in the petal color,
//             less through the veins and the thicker base (cf. Habel et al. 2007 for leaves, leafLook.ts)
//   velvet    the cone-shaped cells of the upper surface scatter light sideways: a soft glow at grazing angles
//             instead of a sharp highlight
//   base      the inner base sits in the shade of the other petals: a little darker (fake ambient occlusion)
// One `amount` (0 – 1) scales everything; 0 = the plain Natural material. Needs the blade's aAlong + aAcross.
// Hooks as leafLook.ts: before <roughnessmap_fragment> (color), after it (roughness), after <normal_fragment_maps>
// (bump), after <lights_fragment_end> (light through, velvet).
import type * as THREE from "three";
import { ALONG } from "./glsl";
import { patchShader } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vPlUv;
`;
const VERT_MAIN = /* glsl */ `
vPlUv = vec2(aAcross * 2.0 - 1.0, aAlong);
`;

const FRAG_HEAD = /* glsl */ `
varying vec2 vPlUv;
uniform float uPlAmt, uPlTrans, uPlSize;
float plVein, plEdge;
// Fan veins: lines of constant "across" (the blade's own width coordinate, so they spread with the petal), twice as
// many past the middle (they fork), fading out at the rim. 1 on a vein.
float petalVein(vec2 uv) {
  float u = uv.x, v = uv.y;
  float n = mix(9.0, 18.0, smoothstep(0.35, 0.7, v));
  float ph = u * n * 0.5 + 0.5;
  float d = abs(fract(ph) - 0.5);
  float w = max(fwidth(ph), 0.002);
  float line = 1.0 - smoothstep(0.06 + w, 0.16 + w, 0.5 - d);
  return line * smoothstep(0.03, 0.12, v) * (1.0 - smoothstep(0.75, 0.98, abs(u))) * (1.0 - 0.5 * v);
}
`;

const FRAG_COLOR = /* glsl */ `
plVein = petalVein(vPlUv) * uPlAmt;
plEdge = max(smoothstep(0.65, 1.0, abs(vPlUv.x)), smoothstep(0.8, 1.0, vPlUv.y));
{
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.08 + 0.025, plVein * 0.6); // paler veins
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(lum), 0.1) * 1.08, plEdge * 0.3 * uPlAmt); // thin rim
  diffuseColor.rgb *= 1.0 - 0.22 * uPlAmt * (1.0 - smoothstep(0.0, 0.3, vPlUv.y)); // shaded base
}
`;

const FRAG_ROUGH = /* glsl */ `
roughnessFactor = mix(roughnessFactor, 0.75, uPlAmt * 0.6); // matte, velvety: no plastic highlight
`;

const FRAG_BUMP = /* glsl */ `
{
  float plH = plVein * uPlSize * 0.004 * (gl_FrontFacing ? -1.0 : 1.0);
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(plH) * r1 + dFdy(plH) * r2);
  vec3 detN = abs(det) * normal - grad; // edge-on or tiny triangles make it zero long: keep the normal then (NaN = black flashes)
  if (dot(detN, detN) > 1e-30) normal = normalize(detN);
}
`;

const FRAG_LIGHT = /* glsl */ `
{
  vec3 plV = normalize(vViewPosition);
  vec3 plCol = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.8)); // through a petal the color gets richer
  // Thin rim and tip let more through; veins and the base less.
  float plT = mix(0.55, 1.0, plEdge) * (1.0 - 0.45 * plVein) * smoothstep(0.0, 0.25, vPlUv.y);
#if NUM_DIR_LIGHTS > 0
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 L = directionalLights[i].direction;
    float back = max(dot(-normal, L), 0.0);
    float through = pow(max(dot(-plV, L), 0.0), 2.0);
    reflectedLight.directDiffuse += directionalLights[i].color * plCol * uPlTrans * plT * back * (0.35 + 0.65 * through) * RECIPROCAL_PI * 5.0;
  }
#endif
  // Velvet: soft glow at grazing angles, in the petal's own color.
  float plG = pow(clamp(1.0 - abs(dot(normal, plV)), 0.0, 1.0), 3.0);
  reflectedLight.indirectDiffuse += diffuseColor.rgb * plG * 0.2 * uPlAmt;
}
`;

/** Adds the petal look to a Natural MeshStandard / MeshPhysical petal material. */
export function applyPetalLook(material: THREE.Material, amount: number, translucency: number, size: number) {
  const u = {
    uPlAmt: { value: amount },
    uPlTrans: { value: translucency },
    uPlSize: { value: Math.max(size, 0.005) },
  };
  patchShader(material, "petal", (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace("#include <roughnessmap_fragment>", `${FRAG_COLOR}\n#include <roughnessmap_fragment>\n${FRAG_ROUGH}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${FRAG_BUMP}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${FRAG_LIGHT}`);
  });
}
