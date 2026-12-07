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
uniform float uPcN, uPcRepeat, uPcSpread, uPcScale, uPcDirBy, uPcRadius;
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
vec3 partColor(float raw) { return rampColor(pingpong(clamp(raw, 0.0, 1.0), uPcRepeat)); }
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
// Same, plus a random 0–1 per cell (z) for the nearest point: flat-colored cells / stones.
vec3 sfCellsId(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 h = sfHash3(i + g);
    vec3 r = g + h - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h.z; } else if (d < d2) { d2 = d; }
  }
  return vec3(sqrt(d1), sqrt(d2), id);
}
float sfTurb(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * abs(noise3(p) * 2.0 - 1.0); p = p * 2.03 + 11.7; a *= 0.5; }
  return s / 0.9375;
}
float sfLine(float x, float w) { return 1.0 - smoothstep(0.0, w + fwidth(x), abs(x)); } // 1 on x = 0
float patternAt(int type, vec3 p) {
  // p: the part's own space × Scale; x = along the part, z = across a blade, y = through it.
  if (type == 1) return smoothstep(0.3, 0.75, sfFbm(p));
  if (type == 6) { // marble: stripes bent by noise, kept to thin veins
    float v = abs(sin(p.x * 1.5 + p.y * 0.7 + sfFbm(p * 0.8) * 6.0));
    return pow(1.0 - v, 6.0);
  }
  if (type == 7) { // wood: rings around the part's length axis, wobbled by noise
    float r = length(p.yz) * 1.5 + sfFbm(p * vec3(0.3, 1.2, 1.2)) * 0.8;
    return smoothstep(0.55, 0.95, fract(r));
  }
  if (type == 5) { // cracks: thin wavy lines where cells meet, big cracks + finer ones between
    vec3 q = p + (vec3(sfFbm(p), sfFbm(p + 5.2), sfFbm(p + 9.7)) - 0.5) * 0.6;
    vec2 a = sfCells(q), b = sfCells(q * 2.7 + 3.0);
    return max(1.0 - smoothstep(0.0, 0.05, a.y - a.x), (1.0 - smoothstep(0.0, 0.04, b.y - b.x)) * 0.6);
  }
  if (type <= 4) {
    vec2 c = sfCells(p);
    if (type == 2) return 1.0 - smoothstep(0.0, 0.09, c.y - c.x); // thin lines where two cells meet
    if (type == 4) return pow(c.x / c.y, 1.6); // scales: 0 at each cell's middle → 1 at its rim
    return 1.0 - smoothstep(0.28, 0.36, c.x); // round spots at the cell centers
  }
  // ---- TSL-Textures-like set (patterns.ts) ----
  if (type == 8) { // brain: folded ridges following warped noise
    float n = sfFbm(p * 0.7 + sfFbm(p * 0.35) * 1.5);
    return smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(n * 28.0));
  }
  if (type == 9) { // bricks: staggered rows (along x), mortar = 1
    vec2 b = vec2(p.x * 0.5, p.z + p.y);
    b.x += 0.5 * mod(floor(b.y), 2.0);
    vec2 f = abs(fract(b) - 0.5);
    return max(smoothstep(0.45, 0.48, f.x), smoothstep(0.42, 0.47, f.y));
  }
  if (type == 10) { // camouflage: four flat levels from layered noise
    float a = step(0.5, sfFbm(p * 0.6)), b = step(0.55, sfFbm(p * 0.9 + 7.3)), c = step(0.6, sfFbm(p * 1.3 + 3.1));
    return c > 0.5 ? 1.0 : b > 0.5 ? 0.66 : a > 0.5 ? 0.33 : 0.0;
  }
  if (type == 11) { // caustics: bright wobbly net (warped cell borders), soft falloff
    vec3 q = p + (vec3(noise3(p * 0.8), noise3(p * 0.8 + 4.0), noise3(p * 0.8 + 8.0)) - 0.5) * 0.9;
    vec2 c = sfCells(q);
    return pow(1.0 - smoothstep(0.0, 0.35, c.y - c.x), 2.5);
  }
  if (type == 12) { // circle decor: rings inside a grid of tiles
    vec2 q = fract(vec2(p.x, p.z + p.y)) - 0.5;
    float r = length(q);
    return sfLine(fract(r * 4.0 + 0.5) - 0.5, 0.08) * (1.0 - smoothstep(0.45, 0.5, r));
  }
  if (type == 13) { // circles: concentric rings around the part's base
    return sfLine(fract(length(p) * 1.5) - 0.5, 0.12);
  }
  if (type == 14) { // clouds: soft warped puffs
    return smoothstep(0.35, 0.85, sfFbm(p * 0.6 + sfFbm(p * 0.3) * 1.2));
  }
  if (type == 15) { // concrete: fine grain + small pits
    vec2 c = sfCells(p * 2.5);
    return clamp(0.5 + (sfFbm(p * 4.0) - 0.5) * 1.4 + (1.0 - smoothstep(0.05, 0.12, c.x)) * 0.5, 0.0, 1.0);
  }
  if (type == 16) { // cork: dense small dark grains
    vec3 c = sfCellsId(p * 2.0);
    return clamp((1.0 - smoothstep(0.1, 0.3, c.x)) * (0.4 + 0.6 * c.z) + noise3(p * 9.0) * 0.25, 0.0, 1.0);
  }
  if (type == 17) { // crumpled fabric: sharp folds = ridges of noise
    float r = 1.0 - abs(sfFbm(p * 0.8) * 2.0 - 1.0);
    return pow(r, 3.0);
  }
  if (type == 18) { // dalmatian: irregular blotches of random size
    vec3 q = p + (vec3(noise3(p * 1.5), noise3(p * 1.5 + 3.0), noise3(p * 1.5 + 6.0)) - 0.5) * 0.5;
    vec3 c = sfCellsId(q);
    return 1.0 - smoothstep(0.15 + 0.2 * c.z, 0.2 + 0.2 * c.z, c.x);
  }
  if (type == 19) { // entangled: three sets of wavy threads crossing
    float s = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      vec3 d = normalize(vec3(cos(fi * 2.1), 0.4 * fi - 0.4, sin(fi * 2.1)));
      s = max(s, sfLine(sin(dot(p, d) * 2.0 + sfFbm(p * 0.7 + fi * 5.0) * 4.0), 0.12));
    }
    return s;
  }
  if (type == 20) return fract(sfFbm(p * 0.5) * 7.0); // fordite: many thin layers, cut through
  if (type == 21) { // grid: thin lines along and across
    vec3 f = abs(fract(p) - 0.5);
    return max(smoothstep(0.45, 0.48, f.x), smoothstep(0.45, 0.48, max(f.y, f.z)));
  }
  if (type == 22) { // halftone: dots on a grid, sized by a slow noise
    vec2 q = fract(vec2(p.x, p.z + p.y) * 2.0) - 0.5;
    float s = 0.55 * sfFbm(p * 0.3);
    return 1.0 - smoothstep(s - 0.03, s + 0.03, length(q));
  }
  if (type == 23) return floor(sfFbm(p * 0.5) * 6.0) / 5.0; // isolayers: flat terraces
  if (type == 24) return sfLine(fract(sfFbm(p * 0.5) * 8.0) - 0.5, 0.06) ; // isolines: contour lines
  if (type == 25) { // karst rock: worn stone with deep cracks
    vec2 c = sfCells(p * 0.8 + sfFbm(p) * 0.4);
    return clamp(pow(sfFbm(p * 1.3), 1.5) * 1.3 + (1.0 - smoothstep(0.0, 0.06, c.y - c.x)) * 0.6, 0.0, 1.0);
  }
  if (type == 26) { // neon lights: glowing tubes along warped lines
    float v = sin(p.x * 1.2 + sfFbm(p * 0.4) * 9.0);
    return exp(-abs(v) * 9.0);
  }
  if (type == 27) return sfFbm(p * 0.5); // perlin: plain soft noise
  if (type == 28) { // polka dots: regular round dots
    vec3 q = fract(p + vec3(0.0, 0.0, 0.5 * mod(floor(p.x), 2.0))) - 0.5;
    return 1.0 - smoothstep(0.22, 0.26, length(q.xz));
  }
  if (type == 29) { // processed wood: straight grain lines along the part
    float g = p.z * 4.0 + p.y * 2.0 + sfFbm(p * vec3(0.15, 1.0, 1.0)) * 2.0;
    return smoothstep(0.6, 1.0, fract(g)) * (0.7 + 0.3 * noise3(p * vec3(0.5, 8.0, 8.0)));
  }
  if (type == 30) { // protozoa: cell walls + a nucleus in each
    vec2 c = sfCells(p + (noise3(p) - 0.5) * 0.3);
    return max(1.0 - smoothstep(0.0, 0.08, c.y - c.x), 1.0 - smoothstep(0.08, 0.13, c.x));
  }
  if (type == 31) { // reticular veins: a fine net of veins at two sizes
    vec3 q = p + (vec3(sfFbm(p), sfFbm(p + 4.0), sfFbm(p + 8.0)) - 0.5) * 0.5;
    vec2 a = sfCells(q), b = sfCells(q * 3.1 + 2.0);
    return max(1.0 - smoothstep(0.0, 0.07, a.y - a.x), (1.0 - smoothstep(0.0, 0.05, b.y - b.x)) * 0.55);
  }
  if (type == 32) { // roman paving: stones of different shades, dark joints
    vec3 c = sfCellsId(p * 0.8);
    float joint = 1.0 - smoothstep(0.03, 0.09, c.y - c.x);
    return max(joint, 0.15 + 0.5 * c.z + (noise3(p * 6.0) - 0.5) * 0.15);
  }
  if (type == 33) return clamp(sfFbm(p * 1.2) * 0.75 + noise3(p * 10.0) * 0.35, 0.0, 1.0); // rough clay
  if (type == 34) { // runny eggs: white blobs with a yolk
    vec3 q = p + (vec3(noise3(p * 1.2), noise3(p * 1.2 + 3.0), 0.0) - 0.5) * 0.5;
    vec2 c = sfCells(q * 0.8);
    return (1.0 - smoothstep(0.32, 0.38, c.x)) * 0.5 + (1.0 - smoothstep(0.13, 0.17, c.x)) * 0.5;
  }
  if (type == 35) return smoothstep(0.45, 0.65, sfFbm(p * 0.9) + (noise3(p * 12.0) - 0.5) * 0.25); // rust
  if (type == 36) return 0.5 + 0.5 * sin(p.x * 1.5 + sfFbm(p * 0.4) * 5.0); // satin: smooth sheen folds
  if (type == 37) return hash31(floor(p * 20.0)); // static noise
  if (type == 38) { // tiger fur: wavy stripes across the part, broken at the ends
    float v = sin(p.x * 2.5 + sfFbm(p * 0.6) * 5.0 + p.z * 0.6);
    return smoothstep(0.45, 0.6, v) * smoothstep(0.25, 0.5, sfFbm(p * 0.9 + 3.0));
  }
  if (type == 39) return sfTurb(p * 0.6); // turbulent smoke
  if (type == 40) return sfCellsId(p).z; // voronoi cells: one flat value per cell
  if (type == 41) { // water drops: round drops of random size, brightest at a highlight
    vec3 c = sfCellsId(p * 1.2);
    float r = 0.12 + 0.2 * c.z;
    return (1.0 - smoothstep(r - 0.03, r, c.x)) * (0.6 + 0.4 * (1.0 - c.x / r));
  }
  if (type == 42) { // watermelon: wobbly dark stripes running along the part
    float a = atan(p.z, p.y) * 4.0 + sfFbm(p * 0.8) * 3.0 + noise3(p * 3.0) * 0.6;
    return smoothstep(0.1, 0.5, sin(a));
  }
  if (type == 43) return 0.5 + 0.5 * sin(p.x * 2.0 + sin(p.z * 1.5 + p.y) * 1.5); // waves
  if (type == 44) { // zebra lines: sharp black-and-white stripes, bent by noise
    return smoothstep(-0.08, 0.08, sin(p.x * 2.5 + sfFbm(p * 0.5) * 6.0));
  }
  if (type == 45) { // stars: tiny bright points, a few bigger
    vec3 c = sfCellsId(p * 2.0);
    float r = 0.04 + 0.1 * pow(c.z, 4.0);
    return 1.0 - smoothstep(0.0, r, c.x);
  }
  if (type == 46) return 0.5 + 0.5 * sin(p.y * 4.0 + sfTurb(p * vec3(0.3, 1.5, 0.3)) * 4.0); // gas giant bands
  if (type == 47) { // photosphere: bright granules with dark lanes
    vec2 c = sfCells(p * 1.5 + sfFbm(p) * 0.3);
    return pow(1.0 - c.x / c.y, 0.7) * (0.75 + 0.25 * noise3(p * 6.0));
  }
  return 0.0;
}
#endif
`;
