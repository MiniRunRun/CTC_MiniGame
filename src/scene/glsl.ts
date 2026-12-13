// Shared GLSL snippets, so every shader uses the same hash / noise / ramp / ping-pong / part-color code.
// Paste them into a shader string with ${...}. Each snippet has an include guard, so two layers (e.g. animation and
// part color, both injected into one material) can paste the same snippet without "redefinition" errors.

/** Random 0–1 from a 2D / 3D point. */
export const HASH = /* glsl */ `
#ifndef GLSL_HASH
#define GLSL_HASH
float hash21(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float hash31(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
#endif
`;

/** Smooth 3D value noise, 0–1. Needs HASH. */
export const NOISE = /* glsl */ `
#ifndef GLSL_NOISE
#define GLSL_NOISE
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash31(i), hash31(i + vec3(1,0,0)), f.x), mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x), mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y),
    f.z);
}
#endif
`;

/** pingpong: t repeated `repeat` times as 0→1→0→1… ; wrap01: any number folded into 0–1 the same way. */
export const PINGPONG = /* glsl */ `
#ifndef GLSL_PINGPONG
#define GLSL_PINGPONG
float pingpong(float t, float repeat) {
  float x = t * repeat;
  float f = fract(x);
  return mod(floor(x), 2.0) == 0.0 ? f : 1.0 - f;
}
float wrap01(float t) { float x = mod(t, 2.0); return x > 1.0 ? 2.0 - x : x; }
#endif
#ifndef GLSL_COLOR_MAP
#define GLSL_COLOR_MAP
// The shared color mapping (ColorSpec shift / levels), applied to the spot on a ramp after Repeat, by every ramp:
// shift slides it along (folding back at the ends, so no seam), levels > 1 cuts it into that many flat bands.
float colorMap(float t, float shift, float levels) {
  if (shift > 0.0) t = wrap01(t + shift);
  if (levels > 1.5) t = min(floor(t * levels), levels - 1.0) / (levels - 1.0);
  return t;
}
#endif
`;

/**
 * `vec3 rampColor(float t)`: smooth blend through the first `count` colors (2–5) of the vec3[5] uniform `name`.
 * `count` is a GLSL float expression (a uniform name or a literal like "5.0").
 */
export const rampN = (name: string, count: string) => /* glsl */ `
vec3 rampColor(float t) {
  float n = ${count};
  float x = clamp(t, 0.0, 1.0) * (n - 1.0);
  float i = min(floor(x), n - 2.0);
  float f = smoothstep(0.0, 1.0, x - i);
  if (i < 0.5) return mix(${name}[0], ${name}[1], f);
  if (i < 1.5) return mix(${name}[1], ${name}[2], f);
  if (i < 2.5) return mix(${name}[2], ${name}[3], f);
  return mix(${name}[3], ${name}[4], f);
}
`;

/**
 * Part color (Material → Color, see scene/partColor.ts): uniforms + `partRaw()` (spot on the ramp before repeat)
 * and `partColor()`. Inputs: along (geometry attribute aAlong, base → tip 0–1), piece (aPiece: x = piece's random
 * start, y = position across the piece), object-space normal and position, and facing (1 = faces the camera).
 * by: 0 part (callers fall back to facing), 1 along, 2 up, 3 facing, 4 noise, 5 piece, 7 direction (uPcDir:
 * across the shape = position projected on it within the bounding sphere uPcCenter/uPcRadius, or facing = normal).
 */
export const PART_COLOR = /* glsl */ `
${HASH}
${NOISE}
${PINGPONG}
#ifndef GLSL_PART_COLOR
#define GLSL_PART_COLOR
uniform vec3 uPcRamp[5];
uniform vec3 uPcDir, uPcCenter;
uniform float uPcN, uPcRepeat, uPcSpread, uPcScale, uPcDirBy, uPcRadius, uPcShift, uPcLevels;
uniform int uPcBy;
${rampN("uPcRamp", "uPcN")}
float partRaw(float along, vec2 piece, vec3 objN, vec3 objP, float facing) {
  if (uPcBy == 1) return along;
  if (uPcBy == 2) return objN.y * 0.5 + 0.5;
  if (uPcBy == 4) return noise3(objP * uPcScale);
  if (uPcBy == 5) return wrap01(piece.x + uPcSpread * piece.y);
  if (uPcBy == 7) return uPcDirBy < 0.5
    ? dot(objP - uPcCenter, uPcDir) / (2.0 * uPcRadius) + 0.5 // straight across the shape
    : dot(objN, uPcDir) * 0.5 + 0.5;                          // by which way the surface faces
  return 1.0 - facing;
}
vec3 partColor(float raw) { return rampColor(colorMap(pingpong(clamp(raw, 0.0, 1.0), uPcRepeat), uPcShift, uPcLevels)); }
#endif
`;

/** `attribute float aAlong;` declared once, however many layers (part color, surface, mix, dream) ask for it. */
export const ALONG = /* glsl */ `
#ifndef ATTR_ALONG
#define ATTR_ALONG
attribute float aAlong;
#endif
`;

/** Pattern type → number used by patternAt() (PatternSpec.type); the list and menu groups live in patterns.ts. */
export { PATTERN_ID as PATTERN_TYPE } from "./patterns";
import { HAMMERED_ID, SURFACE_FIRST } from "./patterns";

/**
 * 3D procedural patterns, 0–1 (scene/surface.ts Pattern, scene/mix.ts mask): `float patternAt(int type, vec3 p)`
 * with fBm noise, Worley cells (F1/F2) and the shapes built from them. Needs nothing else.
 */
export const PATTERN = /* glsl */ `
${HASH}
${NOISE}
#ifndef GLSL_PATTERN
#define GLSL_PATTERN
vec3 sfHash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
float sfFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}
// Distances to the nearest and second-nearest random point (Worley / Voronoi).
vec2 sfCells(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + sfHash3(i + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
// Smooth F1 (Blender's Voronoi "Smooth F1"): distance to the nearest point, with the cell borders rounded off by a
// smooth minimum of width w, so the dents have no creases.
float sfSmoothF1(vec3 p, float w) {
  vec3 i = floor(p), f = fract(p);
  float d = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    float e = length(g + sfHash3(i + g) - f);
    float h = clamp(0.5 + 0.5 * (d - e) / w, 0.0, 1.0);
    d = mix(d, e, h) - h * (1.0 - h) * w;
  }
  return d;
}
#define SURFACE_FIRST ${SURFACE_FIRST}
#define PATTERN_HAMMERED ${HAMMERED_ID}
// Surface patterns (ids ≥ SURFACE_FIRST), 0–1, at q = (across, along) already scaled to repeats; q.x has a whole
// number of repeats around a round part, so they close without a seam.
float surfPattern(int type, vec2 q) {
  int k = type - SURFACE_FIRST;
  float tau = 6.2831853;
  if (k == 0) return 0.5 + 0.5 * cos(tau * q.x);                                   // stripes along the part
  if (k == 1) return 0.5 + 0.5 * cos(tau * (q.y + 0.08 * sin(tau * q.x) + 0.04 * sin(tau * 3.0 * q.x + q.y))); // bands
  if (k == 2) {                                                                     // dots, every other row shifted
    float row = floor(q.y);
    vec2 f = fract(vec2(q.x + 0.5 * mod(row, 2.0), q.y)) - 0.5;
    return 1.0 - smoothstep(0.24, 0.3, length(f));
  }
  if (k == 3) {                                                                     // triangles, up / down by row
    vec2 f = fract(q);
    float y = mod(floor(q.y), 2.0) < 1.0 ? f.y : 1.0 - f.y;
    return smoothstep(-0.04, 0.04, y - abs(f.x - 0.5) * 2.0);
  }
  if (k == 4) return 0.5 + 0.5 * cos(tau * (q.y + abs(fract(q.x) - 0.5) * 1.2));   // zigzag (chevrons)
  return 0.5 + 0.5 * clamp(sin(tau * q.x * 0.5) * sin(tau * q.y * 0.5) * 8.0, -1.0, 1.0); // checker
}
float patternAt(int type, vec3 p) {
  if (type >= SURFACE_FIRST) return surfPattern(type, p.xy); // solid use (Mix masks): the part's x / y
  // Basic patterns only (ids 1–5); the TSL Textures (marble, wood and ids ≥ 8) are in tslTextures.ts.
  if (type == 1) return smoothstep(0.3, 0.75, sfFbm(p));
  // hammered: smooth F1 ^ 2.5 (0 in each dent, 1 on its rounded rim), as in the owner's Blender hammered metal
  if (type == PATTERN_HAMMERED) return clamp(pow(max(sfSmoothF1(p, 0.2), 0.0) / 0.8, 2.5), 0.0, 1.0);
  if (type == 5) { // cracks: thin wavy lines where cells meet, big cracks + finer ones between
    vec3 q = p + (vec3(sfFbm(p), sfFbm(p + 5.2), sfFbm(p + 9.7)) - 0.5) * 0.6;
    vec2 a = sfCells(q), b = sfCells(q * 2.7 + 3.0);
    return max(1.0 - smoothstep(0.0, 0.05, a.y - a.x), (1.0 - smoothstep(0.0, 0.04, b.y - b.x)) * 0.6);
  }
  vec2 c = sfCells(p);
  if (type == 2) return 1.0 - smoothstep(0.0, 0.09, c.y - c.x); // thin lines where two cells meet
  if (type == 4) return pow(c.x / c.y, 1.6); // scales: 0 at each cell's middle → 1 at its rim
  return 1.0 - smoothstep(0.28, 0.36, c.x); // round spots at the cell centers
}
#endif
`;

/**
 * Relief without stair steps (2026-12-12). Taking a bump from dFdx(height), as three's bump map does, gives one slope
 * per 2 × 2 pixels: thin lines turn into blocky steps and any jump in the height into a dashed line. Here a layer
 * works out its height's slope itself, along smooth coordinates (the blade's across / along, or the rest position),
 * and only those coordinates are differentiated on screen.
 *   reliefSize(p, view)          how big one unit of p is on screen's scale (so relief keeps its slope at any plant size)
 *   reliefNormal(n, view, d, f)  the normal tilted by a height that changes by d.x / d.y per pixel right / up
 *   aaKeep(width)                how much of a detail to keep when one period covers `width` of a pixel⁻¹: 1 near, 0
 *                                before it gets smaller than about two pixels (no moiré, no shimmer far away)
 */
export const RELIEF = /* glsl */ `
#ifndef GLSL_RELIEF
#define GLSL_RELIEF
float reliefSize(vec3 p, vec3 view) {
  vec3 px = dFdx(p), py = dFdy(p), sx = dFdx(view), sy = dFdy(view);
  return sqrt((dot(sx, sx) + dot(sy, sy)) / max(dot(px, px) + dot(py, py), 1e-16));
}
vec3 reliefNormal(vec3 n, vec3 view, vec2 d, float face) {
  vec3 sx = dFdx(-view), sy = dFdy(-view);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face;
  vec3 t = abs(det) * n - sign(det) * (d.x * r1 + d.y * r2);
  float l = dot(t, t);
  return l > 1e-30 && l < 1e30 ? t * inversesqrt(l) : n; // zero long or broken on edge-on and tiny triangles: keep the normal (NaN = black flashes)
}
float aaKeep(float width) { return 1.0 - smoothstep(0.12, 0.45, width); }
#endif
`;

/** noise3 with its slope: (value 0–1, d/dx, d/dy, d/dz). Needs HASH. */
export const NOISE_D = /* glsl */ `
#ifndef GLSL_NOISE_D
#define GLSL_NOISE_D
vec4 noise3d(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = hash31(i), b = hash31(i + vec3(1,0,0)), c = hash31(i + vec3(0,1,0)), d = hash31(i + vec3(1,1,0));
  float e = hash31(i + vec3(0,0,1)), g = hash31(i + vec3(1,0,1)), h = hash31(i + vec3(0,1,1)), k = hash31(i + vec3(1,1,1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = b - a + c - d + e - g - h + k;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
#endif
`;

/** Glow shells (Aura, Dream: an enlarged see-through copy of a part). A round part fades by itself where it turns away,
 *  a flat petal does not and showed the copy's hard outline (owner, 2026-12-13: "every glow should be soft"), so on a
 *  blade the light fades out to nothing toward its rim, tip and foot. SOFT_BLADE is defined for blades. */
export const SOFT_HEAD = /* glsl */ `
#ifdef SOFT_BLADE
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
#endif
varying vec2 vSoftAt;
`;
export const SOFT_MAIN = /* glsl */ `
#ifdef SOFT_BLADE
  vSoftAt = vec2(abs(aAcross - 0.5) * 2.0, aAlong);
#else
  vSoftAt = vec2(0.0, 0.5);
#endif
`;
export const SOFT_FRAG = /* glsl */ `
varying vec2 vSoftAt; // 0 middle → 1 rim; 0 foot → 1 tip
float softGlow() {
  float a = (1.0 - smoothstep(0.15, 0.97, vSoftAt.x)) * (1.0 - smoothstep(0.35, 0.97, vSoftAt.y)) * smoothstep(0.0, 0.3, vSoftAt.y);
  return a * a * (3.0 - 2.0 * a);
}
`;
/** Does this geometry say where on a blade each point is? */
export const isBlade = (g: { getAttribute(name: string): unknown } | undefined, doubleSide?: boolean) => !!doubleSide && !!g?.getAttribute("aAcross") && !!g.getAttribute("aAlong");
