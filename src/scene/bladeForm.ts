// Natural blade form 自然形态 in the shader (plant/bladeForm.ts says what and why). Petals, leaves and sepals stay one
// shared flat blade (blade.ts: length +X, width Z, front +Y); here every copy is shaped on its own, before the bud /
// opening bend (bloom.ts), the young-leaf fold (unfold.ts) and the leaf pose (leafPose.ts) bend it as a whole:
//   height   margin ruffle as a buckling cascade (3 scales, each fading in from the margin over ~ its wavelength,
//            uneven spacing and size, the two margins different), soft undulation, radial pleats, lengthwise arch.
//            Normals from the height's slope (central differences).
//   in plane one half wider and the midline bowed (asymmetry)
//   bend     twist about the length, the outer part rolling back (recurve; spiral curl that keeps the length)
//   opening  petals: ruffle and recurve grow with the petal's own openness (edge growth opens the lily, Liang &
//            Mahadevan 2011), pleats are deepest in the bud; leaves: the form grows as the young leaf unfolds
//   micro    in the fragment shader: soft crinkle, forking fibres (petals), pillows / fibres / ribs between the veins
//            (leaves), faded out before they get as small as a pixel, so far plants don't shimmer
// Each copy's seed is the integer part of aGone (assemble.ts packs a per-copy seed there; the fraction is dissolve),
// so a petal keeps its shape every frame and in the garden's batches. Off (no cost but a branch) when uBfE.x = 0.
import * as THREE from "three";
import { ALONG, RELIEF } from "./glsl";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";
import { WIDTH_SAMPLES, type BladeForm } from "../plant/bladeForm";

export interface BladeFormUniforms {
  uBfA: { value: THREE.Vector4 }; // ruffle, waves, cascade, undulate
  uBfB: { value: THREE.Vector4 }; // pleats, pleat count, recurve, twist
  uBfC: { value: THREE.Vector4 }; // asym, arch, micro, vary
  uBfD: { value: THREE.Vector4 }; // length, veins, vein count, vein mode
  uBfE: { value: THREE.Vector4 }; // on, opening source (1 petal bloom, 2 leaf unfold, 0 none), relief emphasis, margin roll
  uBfT: { value: number }; // 1 = the margin has teeth (BladeForm.toothed)
  uBfM: { value: number }; // widest half-width (fraction of length)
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

const HALF = /* glsl */ `
float bfHalf(float v) {
  float x = clamp(v, 0.0, 1.0) * ${(WIDTH_SAMPLES - 1).toFixed(1)};
  int i = int(min(floor(x), ${(WIDTH_SAMPLES - 2).toFixed(1)}));
  return mix(uBfW[i], uBfW[i + 1], x - float(i));
}
`;

// The blade's height field (vertex shader): moves the mesh, and its slope deepens the shading (relief emphasis).
const SHAPE = /* glsl */ `
${HALF}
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
    h += A.x * 0.095 * (w1 + A.z * 0.5 * w2) * base * tip * smoothstep(0.0, 0.16, au); // 0 at the middle, where the two sides meet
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
uniform float uBfT;
uniform float uBfW[${WIDTH_SAMPLES}];
varying vec4 vBf; // across (−1 … 1), along (0 … 1), seed, openness
varying vec2 vBfG; // slope of the height: per unit across, per unit along (fractions of the length)
varying vec3 vBfP; // rest position / length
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
void bfEval() {
  if (bfDone) return;
  bfDone = true;
  bfSd = bfSeed();
  float o = bfOpen();
  bfCopy(bfSd, o, bfA, bfB, bfC);
  float u = aAcross * 2.0 - 1.0, v = aAlong, e = 0.012;
  float L = uBfD.x;
  // toothed leaves: across is measured against the outline without teeth (leafOutline), so the face stays smooth there
  if (uBfT > 0.5 && v > 0.02 && v < 0.98) u = clamp(position.z / (L * max(bfHalf(v), 0.002)), -1.1, 1.1);
  float h0 = bfH(u, v, bfSd, bfA, bfB, bfC);
  float hu = (bfH(u + e, v, bfSd, bfA, bfB, bfC) - bfH(u - e, v, bfSd, bfA, bfB, bfC)) / (2.0 * e);
  float hv = (bfH(u, v + e, bfSd, bfA, bfB, bfC) - bfH(u, v - e, bfSd, bfA, bfB, bfC)) / (2.0 * e);
  bfY = h0 * L;
  bfGrad = vec2(hv, hu / max(bfHalf(v), 0.01));
  vBf = vec4(u, v, bfSd, o);
  vBfG = vec2(hu, hv);
  vBfP = position / L;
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

// Fine relief (2026-12-12, second version: soft plant tissue). Three scales:
//   large   ruffles, pleats, rolls: the mesh itself (bfH)
//   middle  the same shapes shaded a little deeper, from the mesh's own slope blended between its points (vBfG)
//   fine    fibres along the growth direction and a soft crinkle: continuous noise bent by slower noise, splitting in
//           two toward the tip, a few degrees of tilt at most. No repeated sines, no thresholds.
// Every detail fades out before it gets as small as a pixel (aaKeep), and the slope is taken over one pixel of the
// blade's own coordinates (reliefNormal), never from dFdx(height).
const FRAG_HEAD = /* glsl */ `
uniform vec4 uBfA, uBfC, uBfD, uBfE;
uniform float uBfW[${WIDTH_SAMPLES}];
varying vec4 vBf;
varying vec2 vBfG;
varying vec3 vBfP;
uniform float uBfM; // widest half of the blade
${COMMON}
${HALF}
${RELIEF}
// As bfNoise2 with a smoother blend (its slope has no kinks, which would show as faint edges in the shading).
float bfSoft(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float n = i.x + i.y * 57.0;
  return mix(mix(bfHash(n), bfHash(n + 1.0), f.x), mix(bfHash(n + 57.0), bfHash(n + 58.0), f.x), f.y);
}
// One octave of soft noise, −0.5 … 0.5, faded (and skipped) where it is too fine for the pixel; w = its width there.
float bfOct(vec2 p, float w) { return w < 0.45 ? (bfSoft(p) - 0.5) * aaKeep(w) : 0.0; }
// Fibres running along v, x = count across: stretched noise that splits in two toward the tip. −0.5 … 0.5.
float bfFibres(float x, float v, float fx) {
  if (fx >= 0.45) return 0.0;
  float split = smoothstep(0.15, 0.9, v + 0.5 * (bfNoise(x * 0.31 + 2.0) - 0.5)); // each bundle splits at its own place
  return mix(bfOct(vec2(x, v * 2.5), fx), 0.0, split) + (0.35 + 0.7 * split) * bfOct(vec2(x * 2.0 + 17.0, v * 4.0), fx * 2.0);
}
// What bends everything finer, once per pixel: slow noise, and the bend of the side veins.
vec2 bfWarp(vec2 p) {
  float sd = vBf.z;
  return vec2(bfSoft(vec2(p.x * 1.7 + sd, p.y * 2.6 - sd)) - 0.5,
    uBfE.y > 1.5 && uBfD.w < 0.5 ? (bfNoise2(vec2(p.x * 2.5 + 7.0, p.y * 4.0)) - 0.5) * 0.35 * smoothstep(0.0, 0.3, abs(p.x)) : 0.0);
}
// Height at (across, along), fraction of the length; w = the size of a pixel there, b = bfWarp.
float bfMicro(vec2 p, vec2 w, vec2 b, float hw) {
  // on leaves with side veins u runs from the midrib in shares of the widest half, not of the local width, so the
  // relief stays straight past a toothed margin
  float u = p.x, v = p.y, sd = vBf.z, au = abs(u), warp = b.x, z = max(uBfD.z, 1.0);
  float h = 0.0;
  if (uBfE.y < 1.5) {
    // petals / sepals: fibres fanning out from the base, strongest low down; a soft crinkle, more toward the rim
    h += uBfD.y * hw * (0.26 / z) * bfFibres(u * 0.5 * z + 1.6 * warp + sd, v, w.x * 0.5 * z) * smoothstep(0.02, 0.25, v) * (1.0 - 0.5 * v);
    h += uBfC.z * 0.0016 * bfOct(vec2(u * 6.0, v * 9.0) + 1.5 * warp + sd, max(w.x * 6.0, w.y * 9.0)) * (0.5 + au);
    h += uBfC.z * 0.0004 * bfOct(vec2(u * 17.0, v * 26.0) + 3.0 * warp - sd, max(w.x * 17.0, w.y * 26.0)) * (0.5 + au);
  } else {
    if (uBfD.w < 0.5) {
      // net veins: soft uneven pillows between the side veins
      vec2 f = vec2(6.0, z * 1.6), q = vec2(u, v - 0.55 * au) * f + 1.2 * warp + sd;
      float fw = max(w.x * f.x, w.y * f.y);
      h += uBfD.y * 0.0022 * (bfOct(q, fw) + 0.4 * bfOct(q * 2.1 + 3.1, 2.1 * fw)) * smoothstep(0.0, 0.25, au);
      // the tissue between the side veins bulges up, the veins and the midrib stay down (per pixel: the mesh has too
      // few rows for it, which showed as blocks); bent like the veins of the leaf look (leafLook.ts leafBend)
      float ph = (v - uBfM * (0.8 * au + 0.5 * au * au)) * z + b.y;
      h += uBfD.y * 0.028 * hw * (0.5 - 0.5 * cos(6.2832 * ph)) * (0.9 + 1.2 * warp) * aaKeep((w.y + 1.3 * uBfM * w.x) * z)
        * smoothstep(0.0, 0.2, au) * (1.0 - smoothstep(0.7, 1.0, abs(vBf.x))) * smoothstep(0.03, 0.15, v) * (1.0 - smoothstep(0.85, 1.0, v));
    } else if (uBfD.w < 1.5) {
      // parallel veins (lily, grass): fibres along the whole blade
      h += uBfD.y * hw * (0.3 / z) * bfFibres(u * z * 0.7 + 0.8 * warp + sd, v * 0.7, w.x * z * 0.7);
    } else {
      // banana: low ribs across the blade, uneven in spacing and depth
      float fw = (w.y + 0.12 * w.x) * z;
      if (fw < 0.45) {
        float ph = (v - 0.12 * au) * z + 1.3 * warp + 0.35 * bfSoft(vec2(u * 2.0 - sd, v * z * 0.5));
        h += uBfD.y * (0.05 / z) * (0.5 - 0.5 * cos(6.2832 * ph)) * (0.4 + 0.9 * bfSoft(vec2(u * 2.0 + sd, ph * 0.6))) * aaKeep(fw) * smoothstep(0.0, 0.15, au);
      }
    }
    h += uBfC.z * 0.0009 * bfOct(vec2(u * 11.0, v * 18.0) + 2.0 * warp - sd, max(w.x * 11.0, w.y * 18.0));
  }
  return h;
}
`;

const FRAG_BUMP = /* glsl */ `
if (uBfE.x > 0.5) {
  bool bfNet = uBfE.y > 1.5 && uBfD.w < 0.5;
  vec2 bfP = bfNet ? vec2(vBfP.z / uBfM, vBf.y) : vBf.xy, bfDx = dFdx(bfP), bfDy = dFdy(bfP);
  vec2 bfW = abs(bfDx) + abs(bfDy), bfS = clamp(bfW, vec2(0.002), vec2(0.05)), bfG = vec2(0.0);
  if (uBfD.w < 2.5 && max(bfW.x, bfW.y) < 0.075) { // past that every fine detail has faded (the widest one spans a sixth of the blade)
    vec2 bfB = bfWarp(bfP);
    float bfHw = max(bfHalf(bfP.y), 0.002), bfH0 = bfMicro(bfP, bfW, bfB, bfHw);
    bfG += vec2(bfMicro(bfP + vec2(bfS.x, 0.0), bfW, bfB, bfHw) - bfH0, bfMicro(bfP + vec2(0.0, bfS.y), bfW, bfB, bfHw) - bfH0) / bfS;
  }
  normal = reliefNormal(normal, vViewPosition, (vec2(dot(bfG, bfDx), dot(bfG, bfDy)) + uBfE.z * vec2(dot(vBfG, dFdx(vBf.xy)), dot(vBfG, dFdy(vBf.xy)))) * reliefSize(vBfP, vViewPosition) * (gl_FrontFacing ? 1.0 : -1.0), faceDirection);
}
`;

const ZERO = (): BladeFormUniforms => ({
  uBfA: { value: new THREE.Vector4() },
  uBfB: { value: new THREE.Vector4(0, 4, 0, 0) },
  uBfC: { value: new THREE.Vector4() },
  uBfD: { value: new THREE.Vector4(0.1, 0, 8, 0) },
  uBfE: { value: new THREE.Vector4() },
  uBfT: { value: 0 },
  uBfM: { value: 0.2 },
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
      u.uBfT.value = f.toothed ? 1 : 0;
      u.uBfM.value = Math.max(0.01, ...width);
      // the leaf look (leafLook.ts) draws the same vein plan; petals and sepals keep its plain one
      const lv = mat?.userData.leafVeins as { value: THREE.Vector2 } | undefined;
      if (lv && u.uBfE.value.y === 2) lv.value.set(f.veinMode, f.veinMode < 3 ? u.uBfM.value : 0);
      u.uBfE.value.x = on ? 1 : 0;
      u.uBfE.value.z = f.relief;
      u.uBfE.value.w = f.roll;
      for (let i = 0; i < WIDTH_SAMPLES; i++) u.uBfW.value[i] = width[i] ?? 0.2;
    }
  }
}
