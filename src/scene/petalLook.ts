// Petal look 花瓣质感 (Natural on petals). A real petal is not an even sheet of plastic:
//   veins     fine soft veins fan out from the base (no midrib, unlike a leaf), bending and forking toward the tip;
//             they are a little paler and sunk into the surface by a hair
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
import { ALONG, RELIEF } from "./glsl";
import { patchShader } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vPlUv;
varying vec3 vPlP;
uniform float uPlSize;
`;
const VERT_MAIN = /* glsl */ `
vPlUv = vec2(aAcross * 2.0 - 1.0, aAlong);
vPlP = position / uPlSize;
`;

const FRAG_HEAD = /* glsl */ `
${RELIEF}
varying vec2 vPlUv;
uniform float uPlAmt, uPlTrans, uPlSize;
float plVein, plEdge;
varying vec3 vPlP;
float plHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float plNoise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(plHash(i), plHash(i + 1.0), f); }
float plVarN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0;
  return mix(mix(plHash(n), plHash(n + 1.0), f.x), mix(plHash(n + 57.0), plHash(n + 58.0), f.x), f.y); }
// Fan veins: soft threads from the base that bend a little and fork twice, each at its own height, fading out at the
// rim. 0 … 1. fw = size of a pixel across. A thread never gets thinner than a pixel: it gets wider and fainter
// instead, and is gone before two threads meet in one pixel.
const float PL_N = 5.5; // threads per half
float petalBend(vec2 uv) {
  return 0.9 * (plVarN(vec2(uv.x * 1.6 + 5.0, uv.y * 2.2)) - 0.5) + 0.25 * (plVarN(vec2(uv.x * 4.0, uv.y * 5.0 + 9.0)) - 0.5);
}
float petalVein(vec2 uv, float fw, float bend) {
  float v = uv.y;
  float ph = uv.x * PL_N + bend;
  float id = floor(ph), x = fract(ph) - 0.5, cell = smoothstep(0.0, 0.14, 0.5 - abs(x)), r = plHash(id + 3.0);
  float s1 = 0.24 * smoothstep(0.0, 0.45, v - 0.18 - 0.3 * r);
  x = sqrt(x * x + 0.0004) - s1;
  float s2 = 0.11 * smoothstep(0.0, 0.4, v - 0.5 - 0.25 * plHash(id + 11.0)); // one start for both sides: two starts met as a hard dotted line
  x = sqrt(x * x + 0.0002) - s2;
  float w0 = mix(0.085, 0.04, smoothstep(0.1, 0.8, v)), px = fw * PL_N;
  float w = sqrt(w0 * w0 + px * px * 0.5);
  float line = exp(-x * x / (w * w)) * (w0 / w) * aaKeep(px * 1.5) * (0.45 + 0.55 * plHash(id + 7.0)) * cell; // cell: 0 where two threads' cells meet
  return line * smoothstep(0.03, 0.15, v) * (1.0 - smoothstep(0.6, 0.98, abs(uv.x))) * (1.0 - smoothstep(0.65, 1.0, v));
}
`;

const FRAG_COLOR = /* glsl */ `
float plFw = fwidth(vPlUv.x), plKeep = plFw * PL_N * 1.5, plBend = 0.0; // past plKeep 0.45 the veins are gone (aaKeep)
plVein = 0.0;
if (plKeep < 0.45) { plBend = petalBend(vPlUv); plVein = petalVein(vPlUv, plFw, plBend) * uPlAmt; }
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

// The veins are sunk by a hair: at most a few degrees of tilt.
const FRAG_BUMP = /* glsl */ `
if (plKeep < 0.45) {
  vec2 dx = dFdx(vPlUv), dy = dFdy(vPlUv);
  vec2 s = clamp(abs(dx) + abs(dy), vec2(0.002), vec2(0.05));
  vec2 g = (vec2(petalVein(vPlUv + vec2(s.x, 0.0), plFw, plBend), petalVein(vPlUv + vec2(0.0, s.y), plFw, plBend)) * uPlAmt - plVein) / s;
  normal = reliefNormal(normal, vViewPosition, -vec2(dot(g, dx), dot(g, dy)) * 0.0007 * reliefSize(vPlP, vViewPosition) * (gl_FrontFacing ? 1.0 : -1.0), faceDirection);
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
