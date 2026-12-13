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
// Photo maps (leafPhoto.ts, LF_PHOTO): a real leaf photo straightened onto the same (across, along) coordinates
// replaces the generated veins: albedo = photo, thickness = its vein map, normal = its normal map (relief), and
// optionally its height moves the vertices (displacement). A second photo can cover the back (LF_BACK_PHOTO).
// Hooks: before <roughnessmap_fragment> (vein + color), after it (roughness), after <normal_fragment_maps> (bump),
// after <lights_fragment_end> (light through).
import * as THREE from "three";
import type { LeafLookSpec } from "../plant/spec";
import { leafMaps } from "./leafPhoto";
import { ALONG, RELIEF } from "./glsl";
import { patchShader } from "./shaderPatch";

/** Is any of the leaf look switched on? */
export function leafLookOn(l: LeafLookSpec | undefined): l is LeafLookSpec {
  return !!l && (l.veins > 0 || l.gloss > 0 || l.back > 0 || l.vary > 0 || !!l.photo?.src);
}

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vLfUv;
varying float vLfVar;
varying vec3 vLfP;
varying float vLfX;
uniform float uLfSize;
uniform vec2 uLfForm;
#ifdef LF_DISPLACE
uniform sampler2D uLfNrm;
uniform float uLfDisp;
#endif
`;

const VERT_MAIN = /* glsl */ `
vLfUv = vec2(aAcross * 2.0 - 1.0, aAlong);
vLfVar = 0.5;
vLfP = position / uLfSize;
// distance from the midrib as a share of the blade's widest half, so veins run straight past a toothed margin
vLfX = uLfForm.y > 0.0 && uLfForm.x < 2.5 ? position.z / (uLfSize * uLfForm.y) : vLfUv.x;
#ifdef LF_DISPLACE
  // Height from a blurred mip level: broad bulges only (the blade mesh is too coarse for single veins).
  transformed += normalize(objectNormal) * (textureLod(uLfNrm, vec2(aAcross, aAlong), 3.0).a - 0.5) * uLfDisp * uLfSize * 0.12;
#endif
#ifdef USE_INSTANCING
  vLfVar = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
#endif
`;

const FRAG_HEAD = /* glsl */ `
${RELIEF}
varying vec2 vLfUv;
varying float vLfVar;
uniform float uLfVeins, uLfCount, uLfGloss, uLfBack, uLfThick, uLfVary, uLfTrans, uLfSize;
float lfVein;
float lfThickMap = -1.0; // photo thickness 0 … 1 (−1 = no photo)
vec2 lfPuv; // photo coordinates on this side
#ifdef LF_PHOTO
uniform sampler2D uLfAlb, uLfNrm;
uniform float uLfRelief;
#ifdef LF_BACK_PHOTO
uniform sampler2D uLfAlbB, uLfNrmB;
#endif
// Tangent frame from screen derivatives (no tangent attribute needed), as three's perturbNormal2Arb.
vec3 lfPerturb(vec3 eyePos, vec3 N, vec3 mapN, vec2 uv, float fd) {
  vec3 q0 = dFdx(eyePos), q1 = dFdy(eyePos);
  vec2 st0 = dFdx(uv), st1 = dFdy(uv);
  vec3 q1perp = cross(q1, N), q0perp = cross(N, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x;
  vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : fd * inversesqrt(det);
  return normalize(T * (mapN.x * sc) + B * (mapN.y * sc) + N * mapN.z);
}
#endif

varying vec3 vLfP;
varying float vLfX;
uniform vec2 uLfForm; // vein plan (BladeForm.veinMode), widest half of the blade (0 = unknown)
float lfHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float lfNoise2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0;
  return mix(mix(lfHash(n), lfHash(n + 1.0), f.x), mix(lfHash(n + 57.0), lfHash(n + 58.0), f.x), f.y); }
// Vein map: 1 on a vein, 0 between. u = across (−1 … 1, midrib at 0), v = base → tip, fw = size of a pixel. Soft round
// profiles; the side veins bend a little, differ in strength and taper to nothing before the rim. A vein never gets
// thinner than a pixel: it gets wider and fainter instead (no broken lines from afar).
float lfLine(float d, float w0, float px) { float w = sqrt(w0 * w0 + px * px * 0.5); return exp(-d * d / (w * w)) * (w0 / w); }
// p = (distance from the midrib, along); u = share of the way to the rim there. Vein plans by family:
//   0 pinnate (side veins curving toward the tip)   1 parallel along the blade (lily, orchid, grass)
//   2 close side veins straight across (banana)      3 leaflets of a frond: a midrib each      4 succulent: hardly any
float leafBend(vec2 p) { return (lfNoise2(vec2(p.x * 2.5 + 7.0, p.y * 4.0)) - 0.5) * 0.35 * smoothstep(0.0, 0.3, abs(p.x)); }
float leafVein(vec2 p, vec2 fw, float bend, float u) {
  float x = abs(p.x), v = p.y, mode = uLfForm.x;
  float mid = lfLine(p.x, (mode > 2.5 && mode < 3.5 ? 0.11 : 0.055) * (1.15 - 0.85 * v), fw.x) * (1.0 - 0.6 * smoothstep(0.6, 1.0, v));
  if (mode > 3.5) return mid * 0.25;
  if (mode > 2.5) return mid * 0.5;
  float ends = smoothstep(0.02, 0.1, v) * (1.0 - smoothstep(0.85, 1.0, v));
  if (mode > 0.5 && mode < 1.5) {
    // threads beside the midrib that close up toward the tip with the blade
    float n = clamp(uLfCount * 0.7, 3.0, 8.0), ph = u * n + bend * 0.6, id = floor(ph + 0.5), px = fw.x * n * u / max(x, 0.02);
    float line = lfLine(ph - id, 0.1, px) * aaKeep(px) * step(0.5, id) * (0.45 + 0.55 * lfHash(id + (p.x < 0.0 ? 31.0 : 0.0)));
    return 1.0 - (1.0 - mid * 0.8) * (1.0 - line * 0.5 * ends * (1.0 - smoothstep(0.8, 0.97, u)));
  }
  // side veins: leave the midrib at an angle and curve toward the tip
  float hw = uLfForm.y;
  float sweep = mode > 1.5 ? 0.12 * x + 0.1 * x * x : hw > 0.0 ? hw * (0.8 * x + 0.5 * x * x) : 0.55 * x;
  float phase = (v - sweep) * uLfCount + bend, px = (fw.y + (hw > 0.0 ? 1.3 * hw : 0.55) * fw.x) * uLfCount;
  float id = floor(phase + 0.5);
  float side = lfLine(phase - id, 0.085 * (1.0 - 0.55 * min(x, 1.0)), px) * aaKeep(px);
  side *= 0.6 + 0.4 * lfHash(id + (p.x < 0.0 ? 31.0 : 0.0));
  side *= (1.0 - smoothstep(0.5, 0.97, u)) * smoothstep(0.0, 0.06, x) * ends;
  return 1.0 - (1.0 - mid) * (1.0 - side * 0.7);
}
`;

const FRAG_COLOR = /* glsl */ `
#ifdef LF_PHOTO
lfVein = 0.0;
lfPuv = vec2(vLfUv.x * 0.5 + 0.5, vLfUv.y);
vec4 lfAlb = texture2D(uLfAlb, lfPuv);
#ifdef LF_BACK_PHOTO
if (!gl_FrontFacing) { lfPuv.x = 1.0 - lfPuv.x; lfAlb = texture2D(uLfAlbB, lfPuv); } // underside seen mirrored
#endif
diffuseColor.rgb = pow(lfAlb.rgb, vec3(2.2)); // photo is sRGB
lfThickMap = lfAlb.a;
#else
vec2 lfXY = vec2(vLfX, vLfUv.y), lfFw = fwidth(lfXY);
float lfBend = leafBend(lfXY);
lfVein = leafVein(lfXY, lfFw, lfBend, abs(vLfUv.x)) * uLfVeins;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12, 1.18, 0.9) + vec3(0.03, 0.04, 0.0), lfVein * 0.9);
#endif
// Each copy its own shade, and a little yellowing toward the tip.
diffuseColor.rgb *= 1.0 + (vLfVar - 0.5) * 0.35 * uLfVary;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, 1.12, 0.55), smoothstep(0.6, 1.0, vLfUv.y) * uLfVary * 0.45 * vLfVar);
#ifndef LF_BACK_PHOTO
if (!gl_FrontFacing) {
  // Back side: paler, a little grey-blue, no saturated green.
  float lfL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  vec3 pale = mix(diffuseColor.rgb, vec3(lfL), 0.35) * 1.3 + vec3(0.05, 0.06, 0.06);
#ifdef LF_PHOTO
  diffuseColor.rgb = mix(diffuseColor.rgb, pale, uLfBack * 0.45); // the photo already has its own light veins
#else
  diffuseColor.rgb = mix(diffuseColor.rgb, pale, uLfBack);
#endif
}
#endif
`;

const FRAG_ROUGH = /* glsl */ `
roughnessFactor = gl_FrontFacing ? mix(roughnessFactor, 0.22, uLfGloss) : mix(roughnessFactor, 0.95, uLfBack);
`;

const FRAG_BUMP = /* glsl */ `
#ifdef LF_PHOTO
{
  vec3 lfN = texture2D(uLfNrm, lfPuv).xyz * 2.0 - 1.0;
#ifdef LF_BACK_PHOTO
  if (!gl_FrontFacing) lfN = texture2D(uLfNrmB, lfPuv).xyz * 2.0 - 1.0;
#else
  if (!gl_FrontFacing) lfN.xy = -lfN.xy; // the front's grooves are ridges underneath
#endif
  lfN.xy *= uLfRelief;
  normal = lfPerturb(-vViewPosition, normal, lfN, lfPuv, faceDirection);
}
#else
{
  // Veins are shallow grooves on the front and ridges on the back.
  vec2 lfS = clamp(lfFw, vec2(0.002), vec2(0.05));
  vec2 lfDx = dFdx(lfXY), lfDy = dFdy(lfXY);
  float lfU = abs(vLfUv.x), lfUs = lfU / max(abs(vLfX), 0.02) * lfS.x * (vLfX < 0.0 ? -1.0 : 1.0); // the rim share one step sideways
  // depth (share of the length): narrow blades and leaflets have finer, shallower veins
  float lfDeep = uLfForm.x > 3.5 ? 0.002 : uLfForm.x > 2.5 ? 0.0003 : 0.0035 * (uLfForm.y > 0.0 ? min(uLfForm.y / 0.2, 1.0) : 1.0) * (uLfForm.x > 0.5 && uLfForm.x < 1.5 ? 0.35 : 1.0);
  vec2 lfG = (vec2(leafVein(lfXY + vec2(lfS.x, 0.0), lfFw, lfBend, lfU + lfUs), leafVein(lfXY + vec2(0.0, lfS.y), lfFw, lfBend, lfU)) * uLfVeins - lfVein) / lfS;
  normal = reliefNormal(normal, vViewPosition, -vec2(dot(lfG, lfDx), dot(lfG, lfDy)) * lfDeep * reliefSize(vLfP, vViewPosition) * (gl_FrontFacing ? 1.0 : -1.0), faceDirection);
}
#endif
`;

const FRAG_LIGHT = /* glsl */ `
#if NUM_DIR_LIGHTS > 0
{
  vec3 lfV = normalize(vViewPosition);
  // Light through the leaf: saturated yellow-green, less where it is thick (veins block more).
  vec3 lfColor = pow(max(diffuseColor.rgb, vec3(0.0)), vec3(0.75)) * vec3(1.15, 1.25, 0.55);
  float lfK = lfThickMap >= 0.0 ? 3.0 * lfThickMap : 3.0 * lfVein;
  float lfT = exp(-mix(0.2, 2.5, uLfThick) * (1.0 + lfK)) / exp(-0.2);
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
    uLfForm: (material.userData.leafVeins ??= { value: new THREE.Vector2(0, 0) }),
  } as Record<string, { value: unknown }>;
  const defs: Record<string, string> = {};
  if (l.photo?.src) {
    const front = leafMaps(l.photo);
    defs.LF_PHOTO = "";
    uniforms.uLfAlb = { value: front.albedo };
    uniforms.uLfNrm = { value: front.normal };
    uniforms.uLfRelief = { value: l.relief ?? 1 };
    if (l.backPhoto?.src) {
      const back = leafMaps(l.backPhoto);
      defs.LF_BACK_PHOTO = "";
      uniforms.uLfAlbB = { value: back.albedo };
      uniforms.uLfNrmB = { value: back.normal };
    }
    if ((l.displace ?? 0) > 0) {
      defs.LF_DISPLACE = "";
      uniforms.uLfDisp = { value: l.displace };
    }
  }
  const m = material as THREE.Material & { defines?: Record<string, string> };
  m.defines = { ...(m.defines ?? {}), ...defs };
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
