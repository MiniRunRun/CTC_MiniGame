// Leaf look 叶片质感 (Natural on thin blades), after Habel, Kusternig & Wimmer 2007, "Physically Based Real-Time
// Translucency for Leaves". The paper models a leaf as a thin slab with an albedo, normal, thickness and
// translucency map per side; the front is Cook-Torrance (waxy), the back diffuse; light from behind passes through
// by subsurface scattering, less where the leaf is thick (veins) — the dominant look of a backlit leaf.
// We have no scanned maps, so one procedural vein map (midrib + side veins in the blade's (across, along)
// coordinates) drives all of them:
//   color      veins a little lighter / yellower; back side paler; per-copy shade + yellowing tip (vary)
//   roughness  front glossier (gloss), back matte (back)
//   normal     veins sunk on the front, raised on the back (bump, same math as three's perturbNormalArb)
//   light      transmission T = exp(−k · thickness · (1 + 3·vein)) instead of the flat Translucency term, in a
//              saturated yellow-green, using the bumped normal (so grazing back-light shows the leaf's relief)
// Hooks: before <roughnessmap_fragment> (vein + color), after it (roughness), after <normal_fragment_maps> (bump),
// after <lights_fragment_end> (light through).
import type * as THREE from "three";
import type { LeafLookSpec } from "../plant/spec";
import { ALONG } from "./glsl";
import { patchShader } from "./shaderPatch";

/** Is any of the leaf look switched on? */
export function leafLookOn(l: LeafLookSpec | undefined): l is LeafLookSpec {
  return !!l && (l.veins > 0 || l.gloss > 0 || l.back > 0 || l.vary > 0);
}

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vLfUv;
varying float vLfVar;
`;

const VERT_MAIN = /* glsl */ `
vLfUv = vec2(aAcross * 2.0 - 1.0, aAlong);
vLfVar = 0.5;
#ifdef USE_INSTANCING
  vLfVar = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
#endif
`;

const FRAG_HEAD = /* glsl */ `
varying vec2 vLfUv;
varying float vLfVar;
uniform float uLfVeins, uLfCount, uLfGloss, uLfBack, uLfThick, uLfVary, uLfTrans, uLfSize;
float lfVein;

// Vein map: 1 on a vein, 0 between. u = across (−1 … 1, midrib at 0), v = base → tip.
float leafVein(vec2 uv) {
  float u = abs(uv.x), v = uv.y;
  float w = max(fwidth(u), 0.002);
  float mid = 1.0 - smoothstep(0.0, 0.035 * (1.2 - 0.8 * v) + w, u); // midrib, thinner toward the tip
  float phase = (v - 0.55 * u) * uLfCount; // side veins sweep forward toward the tip
  float d = abs(fract(phase) - 0.5);
  float wd = max(fwidth(phase), 0.001);
  float side = 1.0 - smoothstep(0.03 + wd, 0.09 + wd, 0.5 - d); // lines where d → 0.5
  side *= (1.0 - smoothstep(0.7, 0.98, u)) * smoothstep(0.02, 0.08, v) * (1.0 - smoothstep(0.92, 1.0, v));
  side *= 1.0 - 0.5 * u; // thinner / fainter toward the edge
  return max(mid, side * 0.75);
}
`;

const FRAG_COLOR = /* glsl */ `
lfVein = leafVein(vLfUv) * uLfVeins;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.18, 0.9) + vec3(0.03, 0.04, 0.0), lfVein * 0.7);
// Each copy its own shade, and a little yellowing toward the tip.
diffuseColor.rgb *= 1.0 + (vLfVar - 0.5) * 0.35 * uLfVary;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 1.12, 0.55), smoothstep(0.6, 1.0, vLfUv.y) * uLfVary * 0.45 * vLfVar);
if (!gl_FrontFacing) {
  // Back side: paler, a little grey-blue, no saturated green.
  float lfL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  vec3 pale = mix(diffuseColor.rgb, vec3(lfL), 0.35) * 1.3 + vec3(0.05, 0.06, 0.06);
  diffuseColor.rgb = mix(diffuseColor.rgb, pale, uLfBack);
}
`;

const FRAG_ROUGH = /* glsl */ `
roughnessFactor = gl_FrontFacing ? mix(roughnessFactor, 0.22, uLfGloss) : mix(roughnessFactor, 0.95, uLfBack);
`;

const FRAG_BUMP = /* glsl */ `
{
  // Veins are grooves on the front and ridges on the back (height in meters).
  float lfH = lfVein * uLfSize * 0.012 * (gl_FrontFacing ? -1.0 : 1.0);
  vec3 lfSx = dFdx(-vViewPosition), lfSy = dFdy(-vViewPosition);
  vec3 lfR1 = cross(lfSy, normal), lfR2 = cross(normal, lfSx);
  float lfDet = dot(lfSx, lfR1) * faceDirection;
  vec3 lfGrad = sign(lfDet) * (dFdx(lfH) * lfR1 + dFdy(lfH) * lfR2);
  normal = normalize(abs(lfDet) * normal - lfGrad);
}
`;

const FRAG_LIGHT = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 lfV = normalize(vViewPosition);
  // Light through the leaf: saturated yellow-green, less where it is thick (veins block more).
  vec3 lfColor = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.75)) * vec3(1.15, 1.25, 0.55);
  float lfT = exp(-mix(0.2, 2.5, uLfThick) * (1.0 + 3.0 * lfVein)) / exp(-0.2);
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 lfL = directionalLights[i].direction;
    float back = max(dot(-normal, lfL), 0.0);
    float through = pow(max(dot(-lfV, lfL), 0.0), 2.0);
    reflectedLight.directDiffuse += directionalLights[i].color * lfColor * uLfTrans * lfT * back * (0.4 + 0.6 * through) * RECIPROCAL_PI * 6.0;
  }
}
#endif
`;

/** Adds the leaf look to a Natural MeshStandard / MeshPhysical material of a blade (needs aAlong + aAcross). */
export function applyLeafLook(material: THREE.Material, l: LeafLookSpec, translucency: number, size: number) {
  const uniforms = {
    uLfVeins: { value: l.veins },
    uLfCount: { value: l.veinCount },
    uLfGloss: { value: l.gloss },
    uLfBack: { value: l.back },
    uLfThick: { value: l.thickness },
    uLfVary: { value: l.vary },
    uLfTrans: { value: translucency },
    uLfSize: { value: Math.max(size, 0.01) },
  };
  patchShader(material, "leaf", (shader) => {
    Object.assign(shader.uniforms, uniforms);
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
