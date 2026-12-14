// Dying leaf 叶子枯死 (the owner's reference: a leaf turning yellow in patches, eaten). Replaces the plain straw → brown
// wither (wither.ts) on leaf blades with what a real dying leaf does, per copy, growing with its aWither:
//   - yellows in patches: margins and tip first, green blotches hold out longest
//   - small dark brown spots appear
//   - holes are eaten through it and its edge is bitten, each with a thin brown rim (holes show in the shadow too)
//   - at the very end it dries brown all over
// Every leaf is different (seed = instance index) and some are hardly eaten. `uLdDamage` scales the holes / bites
// (spec.leaves.shape.damage). Leaf space comes from the flat blade's rest position (blade.ts) and aAcross.
import * as THREE from "three";
import { HASH, NOISE } from "./glsl";
import { patchShader } from "./shaderPatch";
import { WITHER_UI, WITHER_UI_HEAD } from "./wither";

export interface LeafDecayUniforms {
  uLdL: { value: THREE.Vector2 }; // leaf length, widest half-width (fraction of length)
  uLdDamage: { value: number }; // 0 – 1, holes and bites
  uLdAcross: { value: number }; // 1 when the geometry has aAcross (smooth blades), else no bitten edge
}

const VERT_HEAD = /* glsl */ `
uniform vec2 uLdL;
varying vec3 vLdUv; // along 0 – 1, across in widest half-widths, local across -1 – 1
varying vec2 vLdW; // wither, seed
#if defined(USE_INSTANCING) && !defined(ATTR_WITHER)
#define ATTR_WITHER
attribute float aWither;
#endif
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
`;
const VERT_MAIN = /* glsl */ `
vLdUv = vec3(position.x / max(uLdL.x, 1e-4), position.z / max(uLdL.x * uLdL.y, 1e-4), aAcross * 2.0 - 1.0);
#ifdef USE_INSTANCING
vLdW = vec2(aWither, fract(float(gl_InstanceID) * 0.618034 + 0.137));
#else
vLdW = vec2(0.0, 0.137);
#endif
`;

const FRAG_HEAD = /* glsl */ `
${WITHER_UI_HEAD}
#define LD_DECAY
uniform vec2 uLdL;
uniform float uLdDamage;
uniform float uLdAcross;
varying vec3 vLdUv;
varying vec2 vLdW;
${HASH}
${NOISE}
float ldFbm(vec2 p, float s) {
  return 0.55 * noise3(vec3(p, s)) + 0.3 * noise3(vec3(p * 2.3, s + 3.1)) + 0.15 * noise3(vec3(p * 5.1, s + 7.7));
}
`;
// Start of main: cut the holes and bites; ldRim = how close to a cut edge (for the brown rim).
const FRAG_START = /* glsl */ `
float ldRim = 0.0;
vec2 ldQ = vec2(vLdUv.x, vLdUv.y * uLdL.y);
if (vLdW.x > 0.05 && uLdDamage > 0.001) {
  float eaten = hash21(vec2(vLdW.y * 91.7, 3.3));
  float holes = smoothstep(0.25, 0.9, vLdW.x) * (0.15 + 0.85 * eaten) * uLdDamage;
  float hole = ldFbm(ldQ * 6.5, vLdW.y * 37.0) - (0.8 - 0.2 * holes);
  hole = holes > 0.02 ? hole : -1.0;
  float bite = -1.0;
  if (uLdAcross > 0.5) {
    float bn = ldFbm(vec2(ldQ.x * 7.0, sign(vLdUv.z) * 5.0 + vLdW.y * 11.0), vLdW.y * 53.0 + 9.0);
    bite = (abs(vLdUv.z) - (1.0 - holes * 0.75 * smoothstep(0.45, 0.8, bn))) * 0.4;
  }
  float cut = max(hole, bite);
  if (cut > 0.0) discard;
  ldRim = smoothstep(-0.05, 0.0, cut);
}
`;
// Before lighting: the dying colors (wither.ts skips its own when LD_DECAY is defined).
const FRAG_COLOR = /* glsl */ `
if (vLdW.x > 0.001) {
  float w = vLdW.x;
  float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 straw = mix(vec3(0.9, 0.8, 0.1), UI_PALE, uWitherUi) * (0.8 + 0.5 * lum); // vivid yellow, like the reference
  vec3 dry = mix(vec3(0.45, 0.28, 0.12), UI_MID, uWitherUi) * (0.75 + 0.5 * lum);
  float pn = ldFbm(ldQ * 3.2, vLdW.y * 17.0 + 20.0);
  // Yellow spreads in from the margins and the tip; green blotches go last.
  float yT = 1.25 - 1.75 * w;
  float yel = smoothstep(yT - 0.12, yT + 0.12, pn + 0.28 * abs(vLdUv.z) + 0.15 * vLdUv.x);
  // The green that holds out gets a little deeper (the blotches in the reference read darker than a fresh leaf).
  vec3 c = mix(diffuseColor.rgb * vec3(0.85, 0.95, 0.8), straw, yel);
  c = mix(diffuseColor.rgb, c, smoothstep(0.0, 0.15, w));
  // Brown spots, then at the very end dry brown all over (in patches first).
  float sp = noise3(vec3(ldQ * 24.0, vLdW.y * 29.0 + 40.0));
  float spot = smoothstep(0.8, 0.84, sp + 0.1 * w) * smoothstep(0.2, 0.5, w);
  c = mix(c, mix(vec3(0.33, 0.17, 0.07), UI_DARK, uWitherUi), spot * 0.85);
  float bT = 2.5 - 2.5 * w; // brown only at the very end
  c = mix(c, dry, smoothstep(bT - 0.15, bT + 0.15, pn + 0.3));
  c = mix(c, mix(vec3(0.42, 0.22, 0.09), UI_DARK, uWitherUi), ldRim * 0.9);
  diffuseColor.rgb = c;
}
`;

function patch(material: THREE.Material, u: LeafDecayUniforms, color: boolean) {
  patchShader(material, color ? "leafdecay" : "leafdecay-d", (shader) => {
    Object.assign(shader.uniforms, u, { uWitherUi: WITHER_UI });
    shader.vertexShader = (VERT_HEAD + shader.vertexShader).replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    let f = FRAG_HEAD + shader.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m}\n${FRAG_START}`);
    if (color) f = f.replace("#include <normal_fragment_begin>", `${FRAG_COLOR}\n#include <normal_fragment_begin>`);
    shader.fragmentShader = f;
  });
}

/** Dying-leaf look on a leaf material (+ the holes on its shadow material, if any). */
export function applyLeafDecay(material: THREE.Material, length: number, half: number, hasAcross: boolean, shared?: LeafDecayUniforms): LeafDecayUniforms {
  const u = shared ?? { uLdL: { value: new THREE.Vector2() }, uLdDamage: { value: 0.7 }, uLdAcross: { value: 0 } };
  u.uLdL.value.set(Math.max(length, 1e-4), Math.max(half, 0.02));
  u.uLdAcross.value = hasAcross ? 1 : 0;
  material.userData.leafDecay = u;
  patch(material, u, true);
  return u;
}
export function applyLeafDecayDepth(depth: THREE.Material, u: LeafDecayUniforms) {
  depth.userData.leafDecay = u;
  patch(depth, u, false);
}

export function setLeafDamage(materials: (THREE.Material | null | undefined)[], damage: number) {
  for (const m of materials) {
    const u = m?.userData.leafDecay as LeafDecayUniforms | undefined;
    if (u) u.uLdDamage.value = damage;
  }
}
