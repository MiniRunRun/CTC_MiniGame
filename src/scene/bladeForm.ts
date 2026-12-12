// Natural blade form 自然形态 in the shader (plant/bladeForm.ts says what and why). Petals, leaves and sepals stay one
// shared flat blade (blade.ts: length +X, width Z, front +Y); here every copy is shaped on its own, before the bud /
// opening bend (bloom.ts), the young-leaf fold (unfold.ts) and the leaf pose (leafPose.ts) bend it as a whole:
//   height   margin ruffle as a buckling cascade (3 scales, each fading in from the margin over ~ its wavelength,
//            uneven spacing and size, the two margins different), soft undulation, radial pleats, lengthwise arch,
//            leaves: bulges between the side veins. Normals from the height's slope (central differences).
//   in plane one half wider and the midline bowed (asymmetry)
//   bend     twist about the length, the outer part rolling back (recurve; spiral curl that keeps the length)
//   opening  petals: ruffle and recurve grow with the petal's own openness (edge growth opens the lily, Liang &
//            Mahadevan 2011), pleats are deepest in the bud; leaves: the form grows as the young leaf unfolds
//   micro    in the fragment shader: fine wrinkles, fan striations (petals), quilting between tertiary veins / ribs
//            (leaves), faded out where they would be smaller than a pixel (fwidth), so far plants don't shimmer
// Each copy's seed is the integer part of aGone (assemble.ts packs a per-copy seed there; the fraction is dissolve),
// so a petal keeps its shape every frame and in the garden's batches. Off (no cost but a branch) when uBfE.x = 0.
import * as THREE from "three";
import { ALONG } from "./glsl";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";
import { WIDTH_SAMPLES, type BladeForm } from "../plant/bladeForm";

export interface BladeFormUniforms {
  uBfA: { value: THREE.Vector4 }; // ruffle, waves, cascade, undulate
  uBfB: { value: THREE.Vector4 }; // pleats, pleat count, recurve, twist
  uBfC: { value: THREE.Vector4 }; // asym, arch, micro, vary
  uBfD: { value: THREE.Vector4 }; // length, veins, vein count, vein mode
  uBfE: { value: THREE.Vector4 }; // on, opening source (1 petal bloom, 2 leaf unfold, 0 none), relief emphasis, margin roll
  uBfW: { value: number[] }; // half-width profile, WIDTH_SAMPLES samples base → tip (fraction of length)
}

const COMMON = /* glsl */ `
float bfHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float bfNoise(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(bfHash(i), bfHash(i + 1.0), f); }
float bfNoise2(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = bfHash(i.x + i.y * 57.0), b = bfHash(i.x + 1.0 + i.y * 57.0), c = bfHash(i.x + (i.y + 1.0) * 57.0), d = bfHash(i.x + 1.0 + (i.y + 1.0) * 57.0);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;

// The blade's height field, shared: the vertex shader moves the mesh by it, the fragment shader evaluates it again
// per pixel to deepen its shading (relief emphasis).
const SHAPE = /* glsl */ `
float bfHalf(float v) {
  float x = clamp(v, 0.0, 1.0) * ${(WIDTH_SAMPLES - 1).toFixed(1)};
  int i = int(min(floor(x), ${(WIDTH_SAMPLES - 2).toFixed(1)}));
  return mix(uBfW[i], uBfW[i + 1], x - float(i));
}
// Height above the flat blade at (u across −1 … 1, v along 0 … 1), fraction of the length.
float bfH(float u, float v, float sd, vec4 A, vec4 B, vec4 C) {
  float side = u < 0.0 ? -1.0 : 1.0;
  float au = abs(u);
  float hw = max(bfHalf(v), 0.002);
  float base = smoothstep(0.03, 0.38, v); // the base is held by the stalk / receptacle
  float h = 0.0;
  if (A.x > 0.0) {
    // margin buckling cascade (Marder 2003; Sharon et al. 2007)
    float d = (1.0 - au) * hw; // distance to the margin
    float ss = sd * 7.31 + side * 13.7; // each margin its own
    float s = v + 0.1 * (bfNoise(v * 3.0 + ss) - 0.5); // uneven spacing
    // two scales in the mesh; the third (6.3× as many) is too fine for it and lives in the normals (bfMicro)
    float n1 = A.y, n2 = n1 * 2.6;
    float w1 = (0.55 + 0.9 * bfNoise(v * n1 * 0.8 + ss + 3.0)) * sin(6.2832 * n1 * s + ss) * exp(-d * n1 / 0.35);
    float w2 = (0.5 + bfNoise(v * n2 * 0.7 + ss + 9.0)) * sin(6.2832 * n2 * s + ss * 1.7) * exp(-d * n2 / 0.35);
    float tip = clamp(hw / 0.05, 0.0, 1.0); // no spikes where the blade narrows to a point
    h += A.x * 0.095 * (w1 + A.z * 0.5 * w2) * base * tip;
  }
  // soft rolling of the whole blade
  h += A.w * 0.035 * (bfNoise2(vec2(u * 1.3 + sd, v * 2.2 - sd * 0.7)) - 0.5) * 2.0 * base;
  // radial pleats: ridges and valleys fanning out from the base, a little meandering; deeper where the blade is wide
  if (B.x > 0.0) {
    float uj = u + 0.14 * (bfNoise(v * 2.5 + sd * 3.0) - 0.5) + 0.3 * (bfHash(sd + 4.4) - 0.5) / max(B.y, 1.0);
    float fold = cos(3.14159 * B.y * (uj * 0.5 + 0.5));
    h += B.x * hw * (1.25 / max(B.y, 1.0)) * fold * (0.7 + 0.6 * bfNoise(uj * B.y + sd * 5.0)) * smoothstep(0.02, 0.32, v) * (1.0 - 0.45 * smoothstep(0.6, 1.0, v));
  }
  // lengthwise dome / dish
  h += C.y * 0.09 * sin(3.14159 * v) * (1.0 - 0.5 * au * au);
  // margin roll 翻卷: the sides curl under (+) or up (−), steepest at the rim; each side and stretch a little different
  if (C.w != 0.0) {
    float rk = (1.0 + 0.7 * side * (bfHash(sd + 11.3) - 0.5)) * (0.65 + 0.7 * bfNoise(v * 2.3 + sd + side * 5.0));
    h -= C.w * hw * 1.1 * pow(au, 2.4) * rk * smoothstep(0.04, 0.35, v) * (1.0 - 0.5 * smoothstep(0.85, 1.0, v));
  }
  // leaves, net veins: the tissue between the side veins bulges up, the veins and the midrib stay down
  if (uBfD.y > 0.0 && uBfD.w < 0.5) {
    float ph = (v - 0.55 * au) * uBfD.z;
    float puff = sin(3.14159 * fract(ph));
    h += uBfD.y * 0.022 * hw * puff * smoothstep(0.04, 0.14, au) * (1.0 - smoothstep(0.85, 1.0, au)) * smoothstep(0.03, 0.12, v) * (1.0 - smoothstep(0.9, 1.0, v));
  }
  return h;
}
`;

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
#if defined(USE_INSTANCING) && !defined(ATTR_BLOOM)
#define ATTR_BLOOM
attribute float aBloom;
#endif
#if defined(USE_INSTANCING) && !defined(ATTR_UNFOLD)
#define ATTR_UNFOLD
attribute float aUnfold;
#endif
uniform vec4 uBfA, uBfB, uBfC, uBfD, uBfE;
uniform float uBfW[${WIDTH_SAMPLES}];
varying vec4 vBf; // across (−1 … 1), along (0 … 1), seed, openness
varying vec4 vBfA, vBfB, vBfC; // this copy's form (bfCopy), for the per-pixel relief
${COMMON}
${SHAPE}
float bfSeed() {
#ifdef USE_INSTANCING
  return floor(aGone) + 0.37;
#else
  return 0.37;
#endif
}
float bfOpen() {
#ifdef USE_INSTANCING
  if (uBfE.y > 1.5) return clamp(aUnfold, 0.0, 1.0);
  if (uBfE.y > 0.5) return clamp(aBloom, 0.0, 1.0);
#endif
  return 1.0;
}
// This copy's form: the set form varied by its seed and shaped by its openness.
// A: ruffle, waves, cascade, undulate · B: pleats, count, recurve, twist · C: asym, arch, micro, vary
void bfCopy(float sd, float o, out vec4 A, out vec4 B, out vec4 C) {
  A = uBfA; B = uBfB; C = uBfC;
  // every copy its own (owner, 2026-12-12: "not every leaf and petal the same"): each value scattered on its own hash
  float vr = C.w;
  float h1 = bfHash(sd + 0.11) - 0.5, h2 = bfHash(sd + 1.93) - 0.5, h3 = bfHash(sd + 3.71) - 0.5, h4 = bfHash(sd + 5.27) - 0.5;
  float h5 = bfHash(sd + 6.83) - 0.5, h6 = bfHash(sd + 8.29) - 0.5, h7 = bfHash(sd + 9.47) - 0.5, h8 = bfHash(sd + 10.61) - 0.5;
  A.x *= max(0.2, 1.0 + vr * h1 * 1.5);
  A.y *= 1.0 + vr * h2 * 0.6;
  A.z *= max(0.3, 1.0 + vr * h5 * 1.2);
  A.w *= max(0.2, 1.0 + vr * h3 * 1.6);
  B.x *= max(0.15, 1.0 + vr * h4 * 1.4);
  B.y = max(1.0, B.y + floor(h5 * 2.99 + 0.5) * step(1.5, B.y)); // a fold more or less
  B.z = B.z * (1.0 + vr * h6 * 1.1) + vr * h3 * 0.25;
  B.w = B.w * (1.0 + vr * h1 * 1.4) * sign(h4 + 0.15) + vr * h7 * 0.12; // most turn one way, some the other
  C.x *= max(0.2, 1.0 + vr * h8 * 1.4);
  C.y += vr * h7 * 0.5; // some arch up, some dip
  C.w = uBfE.w * max(0.1, 1.0 + vr * h6 * 1.3) + vr * h2 * 0.25; // margin roll (C.w from here on)
  if (uBfE.y > 1.5) {
    // a young leaf: folded and smooth, the form grows as it opens
    float g = smoothstep(0.1, 1.0, o);
    A.x *= g; A.w *= g; B.w *= g; C.w *= g;
  } else if (uBfE.y > 0.5) {
    // a petal: the margin grows as it opens (ruffle), the fan folds are deepest in the bud, the tips roll back last
    A.x *= 0.2 + 0.8 * smoothstep(0.15, 0.95, o);
    B.x *= 1.0 + 0.7 * (1.0 - o);
    B.z *= smoothstep(0.55, 1.0, o);
    C.w *= smoothstep(0.35, 1.0, o); // the rim rolls back as it opens
  }
}
bool bfDone = false;
float bfY;
vec2 bfGrad; // d(height)/d(x), d(height)/d(z), blade space
vec4 bfA, bfB, bfC;
float bfSd;
// Level of detail: how big this copy's blade is on screen (its length over its distance, × the lens; a fraction of
// half the view height). The form fades out from 0.12 down to 0.06, where the garden swaps in the low mesh
// (gardenBatch.ts LOD_STEPS[1]), so the swap shows nothing and far copies skip the work.
float bfLod() {
#ifdef USE_INSTANCING
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float len = length((modelViewMatrix * instanceMatrix * vec4(uBfD.x, 0.0, 0.0, 0.0)).xyz);
  float s = projectionMatrix[1][1] * len / (projectionMatrix[3][3] > 0.5 ? 1.0 : max(-c.z, 1e-3));
  return smoothstep(0.06, 0.12, s); // flat by the low mesh's step (gardenBatch.ts LOD_STEPS[1])
#else
  return 1.0;
#endif
}
void bfEval() {
  if (bfDone) return;
  bfDone = true;
  bfSd = bfSeed();
  float o = bfOpen();
  float lod = bfLod();
  if (lod <= 0.0) {
    // far: flat, nothing to compute
    bfA = vec4(0.0); bfB = vec4(0.0, 1.0, 0.0, 0.0); bfC = vec4(0.0);
    bfY = 0.0; bfGrad = vec2(0.0);
    vBf = vec4(aAcross * 2.0 - 1.0, aAlong, bfSd, o);
    vBfA = bfA; vBfB = bfB; vBfC = bfC;
    return;
  }
  bfCopy(bfSd, o, bfA, bfB, bfC);
  bfA.x *= lod; bfA.w *= lod; bfB.x *= lod; bfB.z *= lod; bfB.w *= lod; bfC.x *= lod; bfC.y *= lod; bfC.w *= lod;
  float u = aAcross * 2.0 - 1.0, v = aAlong, e = 0.012;
  float L = uBfD.x;
  float h0 = bfH(u, v, bfSd, bfA, bfB, bfC);
  float hu = (bfH(u + e, v, bfSd, bfA, bfB, bfC) - bfH(u - e, v, bfSd, bfA, bfB, bfC)) / (2.0 * e);
  float hv = (bfH(u, v + e, bfSd, bfA, bfB, bfC) - bfH(u, v - e, bfSd, bfA, bfB, bfC)) / (2.0 * e);
  bfY = h0 * L;
  bfGrad = vec2(hv, hu / max(bfHalf(v), 0.01));
  vBf = vec4(u, v, bfSd, o);
  vBfA = bfA; vBfB = bfB; vBfC = bfC;
}
// Twist (about +X) and recurve (a spiral curl from a third of the length: the blade arcs back gradually, as a
// lily's tepal does, instead of folding at one line) at v, for the point and its normal.
float bfTwist(float v) { return bfB.w * 0.95 * pow(clamp(v, 0.0, 1.0), 1.5); }
float bfCurl(float x) {
  float r = max(0.0, x / max(uBfD.x, 1e-4) - 0.32) / 0.68;
  return -bfB.z * 2.0 * r * r; // negative: toward the back (away from the front face)
}
vec2 bfRot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.x * s + p.y * c); }
`;

const NORMAL_MAIN = /* glsl */ `
if (uBfE.x > 0.5) {
  bfEval();
  objectNormal = normalize(objectNormal - vec3(bfGrad.x, 0.0, bfGrad.y) * objectNormal.y);
  objectNormal.yz = bfRot(objectNormal.yz, bfTwist(aAlong));
  float bfTh = bfCurl(position.x);
  objectNormal.xy = bfRot(objectNormal.xy, bfTh + atan(2.0 * bfTh));
}
`;

const VERT_MAIN = /* glsl */ `
if (uBfE.x > 0.5) {
  bfEval();
  transformed.y += bfY;
  // asymmetry: one half wider, the midline bowed
  float bfS1 = bfHash(bfSd + 7.7) * 2.0 - 1.0, bfS2 = bfHash(bfSd + 9.1) * 2.0 - 1.0;
  transformed.z *= 1.0 + bfC.x * 0.2 * sign(transformed.z) * bfS1;
  // the whole blade bowed sideways (in its plane), more toward the tip
  transformed.z += (bfC.x * 0.045 * sin(3.14159 * aAlong) + bfC.x * 0.05 * aAlong * aAlong) * uBfD.x * bfS2;
  transformed.yz = bfRot(transformed.yz, bfTwist(aAlong));
  float bfX0 = 0.32 * uBfD.x;
  float bfTh = bfCurl(position.x);
  if (bfTh != 0.0) transformed.xy = vec2(bfX0, 0.0) + bfRot(transformed.xy - vec2(bfX0, 0.0), bfTh);
}
`;

// Fine relief, in meters, from the blade coordinates: faded where a wrinkle would be smaller than a pixel.
const FRAG_HEAD = /* glsl */ `
uniform vec4 uBfA, uBfC, uBfD, uBfE;
uniform float uBfW[${WIDTH_SAMPLES}];
varying vec4 vBf, vBfA, vBfB, vBfC;
${COMMON}
${SHAPE}
// Relief emphasis (normal map): the blade's own height field again, per pixel, added to the bump once more, so the
// ruffles, pleats and vein puffs the mesh already has shade as if they were (1 + relief)× as deep — the silhouette
// stays the same, and the crests read sharper than the vertex normals can show between the mesh rows.
float bfRelief() {
  return uBfE.z * bfH(vBf.x, vBf.y, vBf.z, vBfA, vBfB, vBfC) * uBfD.x * (gl_FrontFacing ? 1.0 : -1.0);
}
float bfFade(float phase) { return 1.0 - smoothstep(0.25, 0.7, fwidth(phase)); }
float bfMicro() {
  float u = vBf.x, v = vBf.y, sd = vBf.z, L = uBfD.x, au = abs(u);
  float h = 0.0;
  if (uBfE.y > 0.5 && uBfE.y < 1.5 || uBfE.y < 0.5) {
    // petals / sepals: faint striations along the fan veins — uneven in spacing and strength, branching out toward
    // the rim, strongest in the lower half — and a soft crinkle that is stronger near the rim
    float ps = (u * 0.5 + 0.5) * uBfD.z * (0.8 + 0.4 * v) + 1.4 * bfNoise(v * 3.0 + u * 2.0 + sd);
    float pk = 0.35 + 0.65 * bfNoise(floor(ps) * 3.7 + sd);
    h += uBfD.y * 0.0007 * pk * (1.0 - abs(sin(3.14159 * ps))) * bfFade(ps) * smoothstep(0.02, 0.2, v) * (1.0 - 0.6 * v);
    // the finest margin waves of the buckling cascade (too fine for the mesh)
    if (uBfA.x > 0.0) {
      float hw = 0.2;
      { float x = clamp(v, 0.0, 1.0) * ${(WIDTH_SAMPLES - 1).toFixed(1)}; int i = int(min(floor(x), ${(WIDTH_SAMPLES - 2).toFixed(1)})); hw = max(mix(uBfW[i], uBfW[i + 1], x - float(i)), 0.002); }
      float side = u < 0.0 ? -1.0 : 1.0, ss = sd * 7.31 + side * 13.7, n3 = uBfA.y * 6.3;
      float s3 = (v + 0.1 * (bfNoise(v * 3.0 + ss) - 0.5)) * n3;
      h += uBfA.x * uBfA.z * 0.01 * (0.5 + bfNoise(v * n3 * 0.6 + ss + 17.0)) * sin(6.2832 * s3 + ss * 2.3) * exp(-(1.0 - au) * hw * n3 / 0.35) * bfFade(s3) * smoothstep(0.05, 0.4, v);
    }
    vec2 q = vec2(u * 9.0, v * 16.0) + sd;
    h += uBfC.z * 0.0012 * (bfNoise2(q) - 0.5) * bfFade(q.y) * (0.5 + au);
    vec2 q2 = vec2(u * 23.0, v * 41.0) - sd;
    h += uBfC.z * 0.0005 * (bfNoise2(q2) - 0.5) * bfFade(q2.y) * (0.4 + au);
  }
  if (uBfE.y > 1.5) {
    if (uBfD.w < 0.5) {
      // net veins: little pillows between the tertiary veins
      vec2 q = vec2(u * 7.0, (v - 0.55 * au) * uBfD.z * 2.0) + sd;
      float cell = bfNoise2(q) * bfNoise2(q * 1.9 + 3.1);
      h += uBfD.y * 0.004 * cell * bfFade(q.y) * smoothstep(0.05, 0.15, au) * (1.0 - smoothstep(0.9, 1.0, au));
    } else if (uBfD.w < 1.5) {
      // parallel veins: fine ribs along the blade
      float ph = au * uBfD.z;
      h += uBfD.y * 0.002 * abs(sin(3.14159 * ph)) * bfFade(ph);
    } else {
      // banana: corrugated across the blade between the parallel side veins
      float ph = (v - 0.12 * au) * uBfD.z;
      h += uBfD.y * 0.004 * abs(sin(3.14159 * ph)) * bfFade(ph) * smoothstep(0.03, 0.1, au);
    }
    vec2 q = vec2(u * 13.0, v * 24.0) + sd;
    h += uBfC.z * 0.0012 * (bfNoise2(q) - 0.5) * bfFade(q.y);
  }
  return h * L * (1.0 + 0.6 * uBfE.z) * (gl_FrontFacing ? 1.0 : -1.0);
}
`;

const FRAG_BUMP = /* glsl */ `
if (uBfE.x > 0.5) {
  float bfHm = bfMicro() + bfRelief();
  vec3 bfSx = dFdx(-vViewPosition), bfSy = dFdy(-vViewPosition);
  vec3 bfR1 = cross(bfSy, normal), bfR2 = cross(normal, bfSx);
  float bfDet = dot(bfSx, bfR1) * faceDirection;
  vec3 bfGr = sign(bfDet) * (dFdx(bfHm) * bfR1 + dFdy(bfHm) * bfR2);
  normal = normalize(abs(bfDet) * normal - bfGr);
}
`;

const ZERO = (): BladeFormUniforms => ({
  uBfA: { value: new THREE.Vector4() },
  uBfB: { value: new THREE.Vector4(0, 4, 0, 0) },
  uBfC: { value: new THREE.Vector4() },
  uBfD: { value: new THREE.Vector4(0.1, 0, 8, 0) },
  uBfE: { value: new THREE.Vector4() },
  uBfW: { value: new Array(WIDTH_SAMPLES).fill(0.2) },
});

/** Adds the natural form to a blade material (or its shadow depth material). `open`: 1 petal (aBloom), 2 leaf
 *  (aUnfold), 0 none. Apply it after the other vertex patches (bloom, unfold, pose) so it runs first. */
export function applyBladeForm(material: THREE.Material, length: number, open: 0 | 1 | 2, shared?: BladeFormUniforms): BladeFormUniforms {
  const u = shared ?? ZERO();
  u.uBfD.value.x = Math.max(length, 1e-4);
  u.uBfE.value.y = open;
  material.userData.bladeForm = u;
  const depth = material instanceof THREE.MeshDepthMaterial || material instanceof THREE.MeshDistanceMaterial;
  patchShader(material, "bladeform", (shader) => {
    Object.assign(shader.uniforms, u);
    let v = VERT_HEAD + shader.vertexShader;
    if (v.includes("#include <beginnormal_vertex>")) v = v.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${NORMAL_MAIN}`);
    shader.vertexShader = v.replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    if (!depth && shader.fragmentShader.includes("#include <normal_fragment_maps>"))
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${FRAG_BUMP}`);
  });
  return u;
}

export const canForm = canWither;

/** Sets the form on a part's materials (and their shadow materials). */
export function setBladeForm(materials: (THREE.Material | null | undefined)[], f: BladeForm, width: number[], on = true) {
  for (const m of materials) {
    for (const mat of [m, m?.userData.dsDepth as THREE.Material | undefined]) {
      const u = mat?.userData.bladeForm as BladeFormUniforms | undefined;
      if (!u) continue;
      u.uBfA.value.set(f.ruffle, f.waves, f.cascade, f.undulate);
      u.uBfB.value.set(f.pleats, f.pleatCount, f.recurve, f.twist);
      u.uBfC.value.set(f.asym, f.arch, f.micro, f.vary);
      u.uBfD.value.set(u.uBfD.value.x, f.veins, f.veinCount, f.veinMode);
      u.uBfE.value.x = on ? 1 : 0;
      u.uBfE.value.z = f.relief;
      u.uBfE.value.w = f.roll;
      for (let i = 0; i < WIDTH_SAMPLES; i++) u.uBfW.value[i] = width[i] ?? 0.2;
    }
  }
}
