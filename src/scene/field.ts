// Field 图案场 (trial, owner, 2026-12-13: "the presets feel premade; break them into sliders that make really different
// things"; page #pattern, src/pattern/). One chain instead of 54 separate patterns:
//   coordinates (across, along: follows each blade, wraps round stems) → stretch + direction → distortion (noise moves the
//   coordinates of the noise, up to twice: Quilez, "domain warping") → a generator (noise · wave · cells · veins, each
//   with one Shape slider between its extremes) → layers (folded into contour bands) → coverage + softness → steps.
// The result is one number per pixel, and that number drives any of color, relief, gloss, metal, glow and holes at once.
// Every setting is a uniform: one program for all of them, so a slider never recompiles.
import * as THREE from "three";
import { ALONG, HASH, NOISE, RELIEF } from "./glsl";
import { patchShader, patternTime } from "./shaderPatch";

export const FIELD_TYPES = ["noise", "wave", "cells", "veins"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
/** Missing on a material = off (every flower saved before). 0 – 1 unless noted. */
export interface FieldSpec {
  type: FieldType;
  scale: number; // 1 – 16 repeats along the part
  shape: number; // noise: clouds → ridges · wave: lines → rings · cells: spots → mosaic → net · veins: feather → net
  random: number; // how irregular
  distort: number;
  detail: number;
  stretch: number;
  direction: number; // −90 – 90°, 0 = along the part
  layers: number; // 1 – 5
  coverage: number;
  softness: number;
  steps: number; // 0 = smooth, 2 – 8 flat colors
  seed: number; // 0 – 100
  ramp: string[]; // 2 – 5 colors, ground → pattern
  color: number; relief: number; gloss: number; metal: number; glow: number; holes: number; // what it drives
}
export const FIELD_DEFAULT: FieldSpec = {
  type: "noise", scale: 5, shape: 0, random: 1, distort: 0.3, detail: 0.4, stretch: 0, direction: 0, layers: 1, coverage: 0.5, softness: 0.4, steps: 0, seed: 0,
  ramp: ["#f3c9d8", "#e0668e", "#5a2a6e"], color: 1, relief: 0, gloss: 0, metal: 0, glow: 0, holes: 0,
};

/** How busy a pattern may get (owner, 2026-12-13: "not too dense, too noisy; set a maximum"). Scale, layers, distortion and
 *  detail each add lines, so what counts is all of them together: over the limit the layers and the detail give way first,
 *  then the scale. Regular patterns may be denser than irregular ones. */
const BUSIEST: Record<FieldType, number> = { noise: 11, wave: 10, cells: 9, veins: 14 };
export const FIELD_MAX = { scale: 16, layers: 5 };
export function calm(f: FieldSpec): FieldSpec {
  const max = BUSIEST[f.type], bend = f.type === "veins" ? 0.3 : 1.2;
  const rest = (layers: number, detail: number) => (1 + 0.7 * (layers - 1)) * (1 + bend * f.distort) * (1 + 0.8 * detail);
  let layers = Math.min(f.layers, FIELD_MAX.layers), detail = f.detail;
  const k = Math.min(1, max / (f.scale * rest(layers, detail)));
  layers = 1 + (layers - 1) * k; detail *= k;
  return { ...f, layers, detail, scale: Math.min(f.scale, FIELD_MAX.scale, max / rest(layers, detail)) };
}

const HEAD = /* glsl */ `
${HASH}
${NOISE}
${RELIEF}
uniform int uFdType;
uniform float uFdScale, uFdShape, uFdRandom, uFdDistort, uFdDetail, uFdStretch, uFdDir, uFdLayers, uFdCover, uFdSoft, uFdSteps, uFdSeed, uFdN, uFdTime; // uFdTime: the pattern clock, 0 = still
uniform float uFdColor, uFdRelief, uFdGloss, uFdMetal, uFdGlow, uFdHoles;
uniform vec3 uFdRamp[5];
varying vec3 vFdP; // blade: across, along, 0 · round: cos, along, sin
varying vec3 vFdOff;
vec3 fdCol;
float fdM;
vec3 fdHash(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
// fBm with a sliding number of octaves; ridge folds each octave into sharp crests
float fdFbm(vec3 p, float oct, float ridge) {
  float s = 0.0, a = 0.5, w = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = clamp(oct - float(i), 0.0, 1.0);
    if (k <= 0.0) break;
    float n = noise3(p);
    s += a * k * mix(n, 1.0 - abs(2.0 * n - 1.0), ridge);
    w += a * k;
    p = p * 2.03 + 17.1; a *= 0.5;
  }
  return s / w;
}
vec3 fdPush(vec3 p) { return vec3(fdFbm(p, 2.0, 0.0), fdFbm(p + 5.2, 2.0, 0.0), fdFbm(p + 9.7, 2.0, 0.0)) - 0.5; }
// nearest and second-nearest point, and the nearest cell's own random number
vec3 fdCells(vec3 p, float jitter) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z)), h = fdHash(i + g);
    vec3 r = g + mix(vec3(0.5), h, jitter) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) { d2 = d; }
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float fdLine(float x) { return abs(fract(x) - 0.5) * 2.0; } // 1 on each line, 0 half-way between two
// The field at a point of the part (0 – 1, before coverage).
float fdAt(vec3 P) {
  vec3 seed = vec3(uFdSeed * 3.17, uFdSeed * 1.31, uFdSeed * 2.23);
  #ifdef FD_ROUND
    float turn = atan(P.z, P.x) / 6.2831853;
    float tw = uFdDir * P.y * 2.0, ct = cos(tw), st = sin(tw); // direction = twist round the stem
    vec3 p = vec3((P.x * ct - P.z * st) * 0.3, P.y, (P.x * st + P.z * ct) * 0.3);
    turn += tw / 6.2831853;
  #else
    float cd = cos(uFdDir), sd = sin(uFdDir);
    vec3 p = vec3((P.x - 0.5) * 0.45, P.y - 0.5, 0.0);
    p.xy = vec2(p.x * cd - p.y * sd, p.x * sd + p.y * cd);
  #endif
  vec3 at = p;
  p.y *= mix(1.0, 0.08, uFdStretch);
  vec3 drift = vec3(0.0, -uFdTime * 0.16, uFdTime * 0.2);
  vec3 q = p * uFdScale + vFdOff + seed + drift, push = vec3(0.0);
  if (uFdDistort > 0.0) {
    vec3 b = q * 0.55;
    push = fdPush(b);
    if (uFdDistort > 0.4) push = mix(push, fdPush(b + push * 3.0 + 1.7), smoothstep(0.4, 0.8, uFdDistort));
    push *= uFdDistort * (2.0 + 6.0 * uFdDistort);
    q += push;
  }
  float v;
  if (uFdType == 0) {
    v = fdFbm(q, 1.0 + uFdDetail * 5.0, uFdShape);
    v = mix((v - 0.5) * 2.0 + 0.5, (v - 0.55) * 2.2 + 0.5, uFdShape);
  } else if (uFdType == 1) {
    #ifdef FD_ROUND
      float line = turn * max(1.0, floor(uFdScale + 0.5)) + push.x;
    #else
      float line = at.x * uFdScale * 2.2 + push.x;
    #endif
    float ring = length(at * uFdScale * 1.6 + push);
    float x = mix(line, ring, uFdShape);
    x += (noise3(q * 0.8 + 3.0) - 0.5) * uFdRandom * 1.4 + (fdFbm(q * 4.0, 3.0, 0.0) - 0.5) * uFdDetail * 1.2 - uFdTime * 0.1;
    v = 0.5 + 0.5 * sin(6.2831853 * x);
  } else if (uFdType == 2) {
    vec3 c = fdCells(q * 1.2, uFdRandom);
    float spots = 1.0 - c.x * 1.15, net = 1.0 - (c.y - c.x) * 1.5;
    v = uFdShape < 0.5 ? mix(spots, c.z, smoothstep(0.15, 0.5, uFdShape)) : mix(c.z, net, smoothstep(0.5, 0.85, uFdShape));
    v += (fdFbm(q * 4.0, 3.0, 0.0) - 0.5) * uFdDetail * 0.9;
  } else {
    // like a leaf's: a middle line, side lines leaving it at an angle, finer ones between, then a net
    #ifdef FD_ROUND
      float b = fract(turn * 3.0) * 2.0 - 1.0;
    #else
      float b = P.x * 2.0 - 1.0;
    #endif
    vec3 sh = push / max(uFdScale, 1.0);
    if (uFdTime > 0.0) sh.xy += (vec2(noise3(q * 0.6), noise3(q * 0.6 + 7.3)) - 0.5) * 0.12 * min(uFdTime, 1.0); // the veins stay, and waver a little
    b += sh.x * 2.0;
    float a = abs(b), t = P.y + sh.y, n = uFdScale * 0.9;
    float ph = (t - a * 0.42 * (1.0 + uFdDir)) * n + (b > 0.0 ? 0.5 * uFdRandom : 0.0) + (noise3(vec3(a * 2.0, t * n, uFdSeed)) - 0.5) * uFdRandom * 0.5;
    float side = fdLine(ph) * (1.0 - 0.35 * a), fine = fdLine(a * n * 0.6 + floor(ph + 0.5) * 0.37) * 0.8;
    vec3 c = fdCells(q * 1.6, 1.0);
    v = mix(mix(side, max(side, fine), uFdDetail), 1.0 - (c.y - c.x) * 1.7, uFdShape);
    v = max(v, 1.0 - a * 5.0);
  }
  v = clamp(v, 0.0, 1.0);
  if (uFdLayers > 1.0) { float x = v * uFdLayers, f = fract(x); v = mod(floor(x), 2.0) < 0.5 ? f : 1.0 - f; }
  return v;
}
float fdShape(float v, float aa) {
  float c = 1.0 - uFdCover, s = max(mix(0.015, 0.5, uFdSoft), aa);
  return smoothstep(c - s, c + s, v);
}
vec3 fdRamp(float t) {
  float x = clamp(t, 0.0, 1.0) * (uFdN - 1.0), i = min(floor(x), uFdN - 2.0);
  int k = int(i);
  return mix(uFdRamp[k], uFdRamp[k + 1], smoothstep(0.0, 1.0, x - i));
}
`;

/** Draws the field on three's own Standard / Physical material. `across` = the geometry has aAcross. */
export function applyField(material: THREE.Material, spec: FieldSpec, o: { size: number; round: boolean; across: boolean; bounds?: THREE.Sphere; /** seen from afar (the garden) */ lite?: boolean }) {
  const f = calm(spec);
  const ramp = f.ramp.slice(0, 5).map((c) => new THREE.Color(c));
  while (ramp.length < 5) ramp.push(ramp[ramp.length - 1] ?? new THREE.Color("#fff"));
  const u = {
    uFdType: FIELD_TYPES.indexOf(f.type), uFdScale: f.scale, uFdShape: f.shape, uFdRandom: f.random, uFdDistort: f.distort, uFdDetail: f.detail, uFdStretch: f.stretch,
    uFdDir: THREE.MathUtils.degToRad(f.direction), uFdLayers: f.layers, uFdCover: f.coverage, uFdSoft: f.softness, uFdSteps: f.steps, uFdSeed: f.seed, uFdN: Math.max(2, Math.min(5, f.ramp.length)),
    uFdColor: f.color, uFdRelief: f.relief, uFdGloss: f.gloss, uFdMetal: f.metal, uFdGlow: f.glow, uFdHoles: f.holes, uFdRamp: ramp,
    uFdSize: Math.max(o.size, 0.01), uFdMid: o.bounds?.center.clone() ?? new THREE.Vector3(),
  };
  const uniforms = Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }]));
  const defs = `${o.round ? "#define FD_ROUND\n" : ""}${o.lite ? "#define FD_LITE\n" : ""}`;
  Object.assign(uniforms, { uFdTime: patternTime(material) });
  patchShader(material, `field-${o.round ? "r" : "b"}${o.across ? "a" : ""}${o.lite ? "l" : ""}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${ALONG}${o.across ? "#ifndef ATTR_ACROSS\n#define ATTR_ACROSS\nattribute float aAcross;\n#endif" : ""}
uniform float uFdSize;
uniform vec3 uFdMid;
varying vec3 vFdP;
varying vec3 vFdOff;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
{
  vFdOff = vec3(0.0);
  #ifdef USE_INSTANCING
    vFdOff = instanceMatrix[3].xyz * 7.31; // each copy its own stretch of the pattern
  #endif
  ${o.round
    ? `${o.across ? "float fdA = 6.2831853 * aAcross;" : "float fdA = atan(position.z - uFdMid.z, position.x - uFdMid.x);"}
  vFdP = vec3(cos(fdA), aAlong, sin(fdA));`
    : `vFdP = vec3(${o.across ? "aAcross" : "0.5 + (position.z - uFdMid.z) / uFdSize"}, aAlong, 0.0);`}
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${defs}uniform float uFdSize;\n${HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float fdV = fdAt(vFdP), fdAA = min(fwidth(fdV), 0.35);
fdM = fdShape(fdV, fdAA);
if (uFdHoles > 0.0 && fdM > 1.0 - uFdHoles * 0.95) discard;
{
  float t = uFdSteps > 1.5 ? floor(fdM * (uFdSteps - 1.0) + 0.5) / (uFdSteps - 1.0) : fdM;
  fdCol = fdRamp(t);
  diffuseColor.rgb = mix(diffuseColor.rgb, fdCol, uFdColor);
}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.06, fdM * uFdGloss);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 1.0, fdM * uFdMetal);\nroughnessFactor = mix(roughnessFactor, 0.22, fdM * uFdMetal);")
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
if (uFdRelief > 0.0) { // the height one pixel right and up, read from the field itself: no 2 × 2 steps
  vec3 fdPx = dFdx(vFdP), fdPy = dFdy(vFdP);
  #ifdef FD_LITE
    vec2 fdD = vec2(dFdx(fdM), dFdy(fdM)); // the garden: from the neighbouring pixels, so the pattern is worked out once, not three times
  #else
    vec2 fdD = vec2(fdShape(fdAt(vFdP + fdPx), fdAA), fdShape(fdAt(vFdP + fdPy), fdAA)) - fdM;
  #endif
  // as high as the pattern is wide, and gone where it gets finer than the pixels
  float fdTall = uFdRelief * uFdSize * 0.22 / max(uFdScale, 1.0) * aaKeep(length(vec2(length(fdPx), length(fdPy))) * uFdScale);
  fdD = clamp(fdD, -0.6, 0.6) * fdTall;
  normal = reliefNormal(normal, vViewPosition, fdD, faceDirection);
}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += fdCol * fdM * uFdGlow * 1.8;");
  });
}
