// TSL Textures, ported to WebGL GLSL 移植的 TSL 纹理. Source: "TSL Textures" by Pavel Boytchev
// (https://boytchev.github.io/tsl-textures/, MIT License). Each texture below follows its src/<name>.js formula
// line by line, with the same parameters (names, ranges and defaults from its online page) and colors.
// Differences, all because we are WebGL onBeforeCompile patches, not TSL node materials:
//   • noise  = MaterialX Perlin, vec3 Perlin, cell noise and Worley with the same hashes (Bob Jenkins' lookup3) /
//              gradients / fade as three's mx_noise, so the random layouts match the originals.
//   • position = the part's own space, centered on its bounding sphere and scaled to radius ≈ 1 (like their
//              sphere), axes turned so their y (up) runs along the part's length; each copy (leaf, petal) adds
//              its own offset (like their `seed`), so copies differ.
//   • screen-space ones (halftone, static noise) use the part's surface instead of the screen; protozoa's matcap
//              term is left out; the normal-map-only ones (concrete, rough clay, water drops) give a height that
//              drives our Bump (their color stays the part's own).
//   • `seed` is not a slider (the per-copy offset does that job). Opacity outputs are dropped (Fade does it).
// Every texture returns vec4(rgb, value): rgb = its color (or −100 = keep the part's color), value = 0…1 where its
// feature is (stripes, spots, joints…), used by Bump / Holes / Fade / Glow / Depth and as a Lab / Mix mask.

export interface TslParam {
  key: string;
  label: string;
  min: number;
  max: number;
  value: number;
  step?: number;
}
export interface TslColor {
  key: string;
  label: string;
  value: string;
}
export interface TslDef {
  params: TslParam[]; // ≤ 10
  colors: TslColor[]; // ≤ 4
  height?: boolean; // gives a height only (no color): use Bump
  time?: boolean; // moves with time on its own (speed)
}

const S = (value = 2, max = 4, min = 0): TslParam => ({ key: "scale", label: "Scale 缩放", min, max, value });
const p = (key: string, label: string, min: number, max: number, value: number, step?: number): TslParam => ({ key, label, min, max, value, step });
const c = (key: string, label: string, value: string): TslColor => ({ key, label, value });
const COLOR = (v: string) => c("color", "Color 颜色", v);
const BG = (v: string) => c("background", "Background 背景", v);

/** Per pattern name (PatternType). Basic patterns (noise … cracks) are not here: they use Scale + one Color. */
export const TSL: Record<string, TslDef> = {
  marble: { params: [S(1.2), p("thinness", "Thinness 细度", 0, 10, 5), p("noise", "Noise 杂点", 0, 1, 0.3)], colors: [COLOR("#4545d3"), BG("#f0f8ff")] },
  wood: {
    params: [S(2.5, 4, 1), p("rings", "Rings 年轮", 1, 10, 4.5), p("lengths", "Lengths 长度", 1, 10, 1), p("angle", "Angle 角度", -90, 90, 0, 1),
      p("fibers", "Fibers 纤维", 0, 1, 0.3), p("fibersDensity", "Fiber Density 纤维密度", 2, 15, 10)],
    colors: [COLOR("#e7aa00"), BG("#aa5900")], // the original's linear Color(0.8, 0.4, 0) / (0.4, 0.1, 0) as sRGB hex
  },
  brain: { params: [S(), p("smooth", "Smooth 平滑", 0, 1, 0.5)], colors: [COLOR("#ffd0d0"), BG("#500000")] },
  bricks: {
    params: [S(), p("brickShift", "Shift 错位", 1, 4, 2), p("jointSize", "Joint Size 缝宽", 0, 0.2, 0.05, 0.005), p("jointSpan", "Joint Span 缝起伏", 0, 1, 0.5),
      p("jointJitter", "Joint Jitter 缝抖动", 0, 1, 0.5), p("jointBlur", "Joint Blur 缝模糊", 0, 1, 0.03), p("noiseSize", "Noise Size 杂点大小", 0, 1, 0.5),
      p("noiseStrength", "Noise Strength 杂点强度", 0, 1, 0.2), p("colorShade", "Color Shade 砖色差", 0, 1, 0.5)],
    colors: [COLOR("#ff4000"), c("additional", "Additional 第二砖色", "#d0a030"), BG("#aaaaaa")],
  },
  camouflage: { params: [S()], colors: [c("colorA", "Color A", "#c2bea8"), c("colorB", "Color B", "#9c895e"), c("colorC", "Color C", "#92a375"), c("colorD", "Color D", "#717561")] },
  caustics: { params: [S(), p("speed", "Speed 速度", -2, 2, 0)], colors: [COLOR("#50a8c0")], time: true },
  circleDecor: { params: [S(), p("grains", "Grains 颗粒", 0, 1, 0.2), p("complexity", "Complexity 复杂度", 0, 2, 1), p("blur", "Blur 模糊", 0, 1, 0.2)], colors: [COLOR("#000000"), BG("#ffffff")] },
  circles: { params: [S(), p("variety", "Variety 变化", 0, 1, 1)], colors: [COLOR("#f0e0d0")] },
  clouds: { params: [S(), p("density", "Density 密度", 0, 1, 0.5)], colors: [COLOR("#ffffff"), c("subcolor", "Subcolor 暗部", "#a0a0b0")] },
  concrete: { params: [S(), p("density", "Density 密度", 0, 1, 0.5)], colors: [], height: true },
  cork: { params: [S(1), p("straight", "Straight 平直", 0, 3, 1), p("noise", "Noise 杂点", 0, 1, 0.3)], colors: [COLOR("#fff0c0"), BG("#d08060")] },
  crumpled: { params: [S(), p("pinch", "Pinch 揉皱", 0, 1, 0.5)], colors: [COLOR("#b0f0ff"), c("subcolor", "Subcolor 次色", "#4040f0"), BG("#003000")] },
  dalmatian: { params: [S(), p("density", "Density 密度", 0, 1, 0.6)], colors: [COLOR("#ffffff"), BG("#000000")] },
  entangled: { params: [S(), p("density", "Density 密度", 1, 20, 10, 1)], colors: [COLOR("#002040"), BG("#ffffff")] },
  fordite: { params: [S()], colors: [c("color", "Tint 叠加色", "#000000")] },
  grid: { params: [p("countU", "Count U 经线", 6, 100, 32, 1), p("countV", "Count V 纬线", 3, 50, 16, 1), p("thinness", "Thinness 细度", 0, 1, 0.8)], colors: [COLOR("#000000"), BG("#ffffff")] },
  halftone: { params: [S(), p("radius", "Radius 点大小", 0, 2, 0.5)], colors: [c("color", "Dots 网点", "#000000"), BG("#ffffff")] },
  isolayers: { params: [S(), p("layers", "Layers 层数", 3, 30, 10, 1), p("edge", "Edge 边缘", 0, 1, 0.5), p("darkness", "Darkness 暗度", 0, 1, 0)], colors: [COLOR("#fffff0"), BG("#ff4040")] },
  isolines: { params: [S(), p("density", "Density 密度", 1, 200, 40, 1), p("blur", "Blur 模糊", 0, 1, 0.3), p("thinness", "Thinness 细度", 0, 1, 0.6)], colors: [COLOR("#ffffff"), BG("#000000")] },
  karst: { params: [S()], colors: [COLOR("#fff4f0"), BG("#d0d0d0")] },
  neon: { params: [S(), p("thinness", "Thinness 细度", 0, 1, 0.8)], colors: [c("colorA", "Color A", "#ff0000"), c("colorB", "Color B", "#00ff00"), c("colorC", "Color C", "#0000ff"), BG("#000000")] },
  perlin: { params: [S(), p("balance", "Balance 平衡", -3, 3, 0), p("contrast", "Contrast 对比", -2, 2, 0)], colors: [COLOR("#ffffff"), BG("#000000")] },
  polka: { params: [p("count", "Count 数量", 1, 4, 2), p("size", "Size 大小", 0, 1, 0.5), p("blur", "Blur 模糊", 0, 1, 0.25)], colors: [COLOR("#000000"), BG("#ffffff")] },
  processedWood: { params: [S(), p("lengths", "Lengths 长度", 0, 20, 4), p("strength", "Strength 强度", 0, 1, 0.3), p("angle", "Angle 角度", -90, 90, 0, 1)], colors: [COLOR("#702020"), BG("#f0d0a0")] },
  protozoa: { params: [S(1.5), p("fat", "Fat 粗细", 0, 1, 0.7), p("amount", "Amount 数量", 0, 1, 0.4)], colors: [COLOR("#a0a0a0"), c("subcolor", "Subcolor 次色", "#e0e8ff"), BG("#f0f8ff")] },
  veins: { params: [S(), p("reticulation", "Reticulation 网细度", 2, 10, 5), p("strength", "Strength 强度", 0, 1, 0.2), p("organelles", "Organelles 细胞器", 0, 1, 0.2)], colors: [COLOR("#fffff0"), BG("#208020")] },
  paving: { params: [S(), p("depth", "Depth 深度", 0, 1, 0.5)], colors: [c("color", "Stone 石面", "#ffffff"), c("background", "Joint 缝", "#000000")] },
  clay: { params: [S(), p("curvature", "Curvature 弯曲", 0, 1, 0.2)], colors: [], height: true },
  eggs: { params: [S(1), p("sizeYolk", "Yolk Size 蛋黄", 0, 1, 0.2), p("sizeWhite", "White Size 蛋白", 0, 1, 0.7)], colors: [c("colorYolk", "Yolk 蛋黄", "#ffa500"), c("colorWhite", "White 蛋白", "#ffffff"), BG("#d3d3d3")] },
  rust: {
    params: [S(2, 14), p("iterations", "Iterations 层次", 4, 10, 8, 1), p("amount", "Amount 锈量", -1, 1, -0.3), p("noise", "Noise 杂点", 0, 1, 0.5), p("noiseScale", "Noise Scale 杂点大小", 0, 1, 0.5)],
    colors: [COLOR("#c08000"), BG("#000020")],
  },
  satin: { params: [S()], colors: [COLOR("#7080ff"), BG("#000050")] },
  static: { params: [S(), p("delay", "Delay 刷新间隔", 0, 1, 0), p("balance", "Balance 平衡", -3, 3, 0), p("contrast", "Contrast 对比", -2, 2, 0)], colors: [COLOR("#ffffff"), BG("#000000")], time: true },
  tiger: { params: [S(), p("lengths", "Lengths 条纹长", 0, 20, 4), p("blur", "Blur 模糊", 0, 1, 0.3), p("strength", "Strength 强度", 0, 1, 0.3), p("hairs", "Hairs 毛发", 0, 1, 0.5)], colors: [COLOR("#ffaa00"), c("bottomColor", "Bottom 底色", "#ffffee")] },
  smoke: { params: [S(), p("speed", "Speed 速度", -2, 2, 0), p("details", "Details 细节", 1, 10, 5, 1)], colors: [COLOR("#ffffff"), BG("#000000")], time: true },
  voronoi: { params: [S(), p("facet", "Facet 平面化", 0, 1, 0), p("variation", "Variation 彩色", 0, 1, 0)], colors: [COLOR("#000000"), BG("#c0d0ff")] },
  drops: { params: [S(1.4), p("density", "Density 密度", 0, 1, 0.5)], colors: [], height: true },
  watermelon: { params: [S(), p("stripes", "Stripes 条纹数", 4, 30, 12, 1), p("variation", "Variation 变化", 0, 1, 0.5), p("noise", "Noise 杂点", 0, 1, 0.25)], colors: [COLOR("#9acd32"), BG("#006400")] },
  waves: {
    params: [S(), p("speed", "Speed 速度", -2, 2, 0), p("level", "Level 水位", -1, 1, -0.4), p("rough", "Rough 粗糙", 1, 15, 10), p("height", "Height 浪高", 0, 1, 0.5), p("foamSize", "Foam 浪花", 0, 1, 0.2)],
    colors: [COLOR("#ffffff"), BG("#2060ff")],
    time: true,
  },
  zebra: { params: [S(), p("thinness", "Thinness 细度", 0, 1, 0.5), p("phi", "Phi 方向", 0, 3.1416, 0), p("theta", "Theta 方向", 0, 6.2832, 0)], colors: [COLOR("#000000"), BG("#ffffff")] },
  stars: { params: [S(), p("density", "Density 密度", 0, 5, 2), p("variation", "Variation 色变", 0, 1, 0)], colors: [COLOR("#fff5f0"), BG("#000060")] },
  gasGiant: { params: [S(), p("turbulence", "Turbulence 湍流", 0, 1, 0.3), p("blur", "Blur 模糊", 0, 1, 0.6)], colors: [c("colorA", "Color A", "#fff8f0"), c("colorB", "Color B", "#f0e8b0"), c("colorC", "Color C", "#afa0d0")] },
  photosphere: { params: [S()], colors: [COLOR("#ffff00"), BG("#ff0000")] },
};

/** The values to use for a pattern: saved ones (if they still fit) or the defaults. */
export function tslValues(type: string, saved?: Record<string, number[]>, savedColors?: Record<string, string[]>) {
  const d = TSL[type];
  if (!d) return null;
  const sp = saved?.[type];
  const sc = savedColors?.[type];
  return {
    params: d.params.map((q, i) => (sp && typeof sp[i] === "number" ? sp[i] : q.value)),
    colors: d.colors.map((q, i) => (sc && sc[i] ? sc[i] : q.value)),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// GLSL. Helpers are shared (include guard); each texture is its own function body, so a material compiles only
// the one it uses (txPatternN, with N = the pattern id from patterns.ts).

export const TSL_HELPERS = /* glsl */ `
#ifndef GLSL_TSL
#define GLSL_TSL
#define TX_PI 3.14159265
uint txRot(uint x, uint k) { return (x << k) | (x >> (32u - k)); }
// MaterialX hash (Bob Jenkins' final mix), as in three's mx_noise.
void txFinal(inout uint a, inout uint b, inout uint c) {
  c ^= b; c -= txRot(b, 14u); a ^= c; a -= txRot(c, 11u); b ^= a; b -= txRot(a, 25u);
  c ^= b; c -= txRot(b, 16u); a ^= c; a -= txRot(c, 4u); b ^= a; b -= txRot(a, 14u);
  c ^= b; c -= txRot(b, 24u);
}
void txMix(inout uint a, inout uint b, inout uint c) {
  a -= c; a ^= txRot(c, 4u); c += b;
  b -= a; b ^= txRot(a, 6u); a += c;
  c -= b; c ^= txRot(b, 8u); b += a;
  a -= c; a ^= txRot(c, 16u); c += b;
  b -= a; b ^= txRot(a, 19u); a += c;
  c -= b; c ^= txRot(b, 4u); b += a;
}
uint txHash(int x, int y) {
  uint a = 0xdeadbeefu + (2u << 2u) + 13u;
  uint b = a, c = a;
  a += uint(x); b += uint(y);
  txFinal(a, b, c);
  return c;
}
uint txHash(int x, int y, int z) {
  uint a = 0xdeadbeefu + (3u << 2u) + 13u;
  uint b = a, c = a;
  a += uint(x); b += uint(y); c += uint(z);
  txFinal(a, b, c);
  return c;
}
uint txHash(int x, int y, int z, int w) {
  uint a = 0xdeadbeefu + (4u << 2u) + 13u;
  uint b = a, c = a;
  a += uint(x); b += uint(y); c += uint(z);
  txMix(a, b, c);
  a += uint(w);
  txFinal(a, b, c);
  return c;
}
float txGrad(uint h, float x, float y, float z) {
  h &= 15u;
  float u = h < 8u ? x : y;
  float v = h < 4u ? y : ((h == 12u || h == 14u) ? x : z);
  return ((h & 1u) != 0u ? -u : u) + ((h & 2u) != 0u ? -v : v);
}
float txFade(float t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }
// mx_noise_float: Perlin gradient noise, about −1 … 1.
float txNoise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  int X = int(i.x), Y = int(i.y), Z = int(i.z);
  float u = txFade(f.x), v = txFade(f.y), w = txFade(f.z);
  float n000 = txGrad(txHash(X, Y, Z), f.x, f.y, f.z);
  float n100 = txGrad(txHash(X + 1, Y, Z), f.x - 1.0, f.y, f.z);
  float n010 = txGrad(txHash(X, Y + 1, Z), f.x, f.y - 1.0, f.z);
  float n110 = txGrad(txHash(X + 1, Y + 1, Z), f.x - 1.0, f.y - 1.0, f.z);
  float n001 = txGrad(txHash(X, Y, Z + 1), f.x, f.y, f.z - 1.0);
  float n101 = txGrad(txHash(X + 1, Y, Z + 1), f.x - 1.0, f.y, f.z - 1.0);
  float n011 = txGrad(txHash(X, Y + 1, Z + 1), f.x, f.y - 1.0, f.z - 1.0);
  float n111 = txGrad(txHash(X + 1, Y + 1, Z + 1), f.x - 1.0, f.y - 1.0, f.z - 1.0);
  return 0.982 * mix(mix(mix(n000, n100, u), mix(n010, n110, u), v), mix(mix(n001, n101, u), mix(n011, n111, u), v), w);
}
// 2D mx_noise_float: what TSL's noise() does with a float argument (it becomes vec2(x, x)).
float txGrad2(uint h, float x, float y) {
  h &= 7u;
  float u = h < 4u ? x : y, v = 2.0 * (h < 4u ? y : x);
  return ((h & 1u) != 0u ? -u : u) + ((h & 2u) != 0u ? -v : v);
}
float txNoise2(vec2 p) {
  vec2 i = floor(p), f = p - i;
  int X = int(i.x), Y = int(i.y);
  float u = txFade(f.x), v = txFade(f.y);
  return 0.6616 * mix(mix(txGrad2(txHash(X, Y), f.x, f.y), txGrad2(txHash(X + 1, Y), f.x - 1.0, f.y), u),
                      mix(txGrad2(txHash(X, Y + 1), f.x, f.y - 1.0), txGrad2(txHash(X + 1, Y + 1), f.x - 1.0, f.y - 1.0), u), v);
}
float txNoise(vec3 p, float m, float a) { return txNoise(p) * m + a; }
vec3 txGrad3(int X, int Y, int Z, float x, float y, float z) {
  return vec3(txGrad(txHash(X, Y, Z, 0), x, y, z), txGrad(txHash(X, Y, Z, 1), x, y, z), txGrad(txHash(X, Y, Z, 2), x, y, z));
}
// mx_noise_vec3: three independent Perlin noises (MaterialX's 4-argument hash).
vec3 txNoise3(vec3 p) {
  vec3 i = floor(p), f = p - i;
  int X = int(i.x), Y = int(i.y), Z = int(i.z);
  float u = txFade(f.x), v = txFade(f.y), w = txFade(f.z);
  vec3 n000 = txGrad3(X, Y, Z, f.x, f.y, f.z);
  vec3 n100 = txGrad3(X + 1, Y, Z, f.x - 1.0, f.y, f.z);
  vec3 n010 = txGrad3(X, Y + 1, Z, f.x, f.y - 1.0, f.z);
  vec3 n110 = txGrad3(X + 1, Y + 1, Z, f.x - 1.0, f.y - 1.0, f.z);
  vec3 n001 = txGrad3(X, Y, Z + 1, f.x, f.y, f.z - 1.0);
  vec3 n101 = txGrad3(X + 1, Y, Z + 1, f.x - 1.0, f.y, f.z - 1.0);
  vec3 n011 = txGrad3(X, Y + 1, Z + 1, f.x, f.y - 1.0, f.z - 1.0);
  vec3 n111 = txGrad3(X + 1, Y + 1, Z + 1, f.x - 1.0, f.y - 1.0, f.z - 1.0);
  return 0.982 * mix(mix(mix(n000, n100, u), mix(n010, n110, u), v), mix(mix(n001, n101, u), mix(n011, n111, u), v), w);
}
float txFractal(vec3 p, float oct) {
  float r = 0.0, a = 1.0;
  int n = int(oct);
  for (int i = 0; i < 16; i++) { if (i >= n) break; r += a * txNoise(p); a *= 0.5; p *= 2.0; }
  return r;
}
vec3 txFractal3(vec3 p, float oct) {
  vec3 r = vec3(0.0); float a = 1.0;
  int n = int(oct);
  for (int i = 0; i < 16; i++) { if (i >= n) break; r += a * txNoise3(p); a *= 0.5; p *= 2.0; }
  return r;
}
// mx_cell_noise_vec3: random 0–1 per integer cell.
vec3 txCell(vec3 c) {
  int X = int(floor(c.x)), Y = int(floor(c.y)), Z = int(floor(c.z));
  return vec3(float(txHash(X, Y, Z, 0)), float(txHash(X, Y, Z, 1)), float(txHash(X, Y, Z, 2))) / 4294967295.0;
}
// mx_worley_noise_vec3: the nearest three cell points (F1, F2, F3), jitter 1, same hash as MaterialX. three's TSL wrapper
// passes metric 1, so these are SQUARED distances (no sqrt) — that is what the originals were tuned with.
vec3 txWorley(vec3 p) {
  vec3 i = floor(p), f = p - i;
  float d1 = 1e6, d2 = 1e6, d3 = 1e6;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + txCell(i + g) - f;
    float d = dot(r, r);
    if (d < d1) { d3 = d2; d2 = d1; d1 = d; } else if (d < d2) { d3 = d2; d2 = d; } else if (d < d3) { d3 = d; }
  }
  return vec3(d1, d2, d3);
}
float txVoronoi(vec3 p) { return txWorley(p).x; }
float txVnoise(vec3 v) { return fract(sin(dot(v, vec3(12.9898, 78.233, -97.5123))) * 43758.5453) * 2.0 - 1.0; }
float txRemapExp(float x, float a, float b, float lo, float hi) {
  x = (x - a) / (b - a);
  return pow(2.0, x * log2(hi / lo) + log2(lo));
}
float txHslH(float h, float s, float l, float n) {
  float k = mod(n + h * 12.0, 12.0);
  float a = s * min(l, 1.0 - l);
  return l - a * max(-1.0, min(min(k - 3.0, 9.0 - k), 1.0));
}
vec3 txHsl(vec3 c) {
  float h = fract(fract(c.x) + 1.0), s = clamp(c.y, 0.0, 1.0), l = clamp(c.z, 0.0, 1.0);
  return vec3(txHslH(h, s, l, 0.0), txHslH(h, s, l, 8.0), txHslH(h, s, l, 4.0));
}
vec3 txToHsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float H = 0.0, S = 0.0, L = (mx + mn) / 2.0;
  if (mn != mx) {
    float d = mx - mn;
    S = L <= 0.5 ? d / (mn + mx) : d / (2.0 - mn - mx);
    if (mx == c.r) H = (c.g - c.b) / d + (c.g <= c.b ? 6.0 : 0.0);
    else if (mx == c.g) H = (c.b - c.r) / d + 2.0;
    else H = (c.r - c.g) / d + 4.0;
    H /= 6.0;
  }
  return vec3(H, S, L);
}
vec3 txSpherical(float phi, float theta) { return vec3(sin(theta) * sin(phi), cos(phi), cos(theta) * sin(phi)); }
vec2 txEquirect(vec3 d) { return vec2(atan(d.z, d.x) * (0.5 / TX_PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / TX_PI + 0.5); }
vec3 txRotate(vec3 v, vec3 r) { // three's rotate(vec3, vec3): X · Y · Z
  float cx = cos(r.x), sx = sin(r.x), cy = cos(r.y), sy = sin(r.y), cz = cos(r.z), sz = sin(r.z);
  mat3 X = mat3(1.0, 0.0, 0.0, 0.0, cx, -sx, 0.0, sx, cx);
  mat3 Y = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy);
  mat3 Z = mat3(cz, -sz, 0.0, sz, cz, 0.0, 0.0, 0.0, 1.0);
  return X * Y * Z * v;
}
#endif
`;

/** One texture's body: inputs L (centered part space, radius ≈ 1, y = along the part), O (per-copy offset),
 *  P[10] (params in TSL[type].params order), C[4] (colors), T (seconds). Returns vec4(rgb, value). */
const BODY: Record<string, string> = {
  marble: `
  vec3 pos = (L + O) * exp(P[0]);
  float k = txNoise(pos) + txNoise(pos * 2.0) * 0.5 + txNoise(pos * 6.0) * 0.1;
  k = 1.0 - pow(abs(k), 2.5);
  float maxS = 1.0 - pow(0.5, P[1] + 7.0), minS = 1.0 - pow(0.5, (P[1] + 7.0) * 0.5);
  if (k > maxS) k = 1.0;
  else if (k < minS) k = 0.0;
  else { k = pow((k - minS) / (maxS - minS), 5.0) * 0.75; k *= 0.5 + txNoise(pos * 2.0) * 1.5; }
  k += P[2] * pow(abs(txNoise(pos * 150.0)), 3.0);
  return vec4(mix(C[1], C[0], k), clamp(k, 0.0, 1.0));`,
  wood: `
  float an = radians(P[3]);
  vec3 q = L + O;
  vec3 pl = vec3(q.x * cos(an) - q.y * sin(an), q.x * sin(an) + q.y * cos(an), q.z);
  vec3 pos = pl * exp(P[0] - 3.0) * vec3(1.0 / P[2], 4.0, 1.0 / P[2]);
  float k = (txNoise(pos) + 1.0) * 10.0 * P[1];
  k = (cos(k + cos(k)) + 1.0) / 2.0;
  float kk = 0.0, sum = 0.0, pw = 2.0;
  vec3 sc = exp(P[0] - 2.0) * vec3(1.0, P[5], 1.0);
  for (int i = 0; i < 10; i++) { kk += pw * txNoise(pl * sc); sum += pw; sc *= 1.8; pw *= 0.6; }
  kk = (sin(kk * 5.0 / sum * 10.0) + 1.0) / 2.0;
  float m = mix(k, kk, P[4]);
  return vec4(mix(C[0], C[1], m), m);`,
  brain: `
  vec3 pos = (L + O) * exp(P[0] / 3.0);
  float oct = exp((1.0 - P[1]) * 2.0);
  float n = pow(clamp((txFractal(pos * 5.0, oct) + 1.0) / 2.0, 0.0, 1.0), 2.0);
  return vec4(mix(C[0], C[1], n), 1.0 - n);`,
  bricks: `
  vec3 pos = (L + O) * exp(P[0]);
  vec3 size = vec3(2.0, 1.0, 2.0);
  vec3 fl = floor(pos / size) / P[1];
  vec3 offs = vec3(fl.y, 0.0, fl.y);
  vec3 ps = fract(fract(pos / size) + offs) * size;
  float js = P[2], jb = P[5];
  vec3 n = txFractal3(pos * txRemapExp(P[3], 0.0, 1.0, 20.0, 0.2), 3.0) / txRemapExp(P[4], 0.0, 1.0, 500.0, 1.0);
  float border = clamp(
      (1.0 - smoothstep(size.y - js - jb, size.y - js, ps.y + n.z)) * smoothstep(js, js + jb, ps.y + n.y)
    * (1.0 - smoothstep(size.x - js - jb, size.x - js, ps.x + n.y)) * smoothstep(js, js + jb, ps.x + n.x)
    * (1.0 - smoothstep(size.z - js - jb, size.z - js, ps.z + n.x)) * smoothstep(js, js + jb, ps.z + n.z), 0.0, 1.0);
  vec3 id = floor(pos / size + offs).zxy;
  float shade = mix(1.0, clamp(pow((txNoise2(vec2(txNoise(id * 100.0 + TX_PI) * 10.0)) + 2.0) / 2.0, 4.0), 0.0, 1.0), P[8]);
  float ns = txNoise(pos * txRemapExp(P[6], 0.0, 1.0, 5.0, 250.0)) * P[7] + 1.0;
  float bn = txNoise2(vec2(txNoise(id * 200.0 + TX_PI) * 10.0)) + 1.0;
  vec3 bc = mix(C[0], C[1], bn * bn);
  return vec4(mix(C[2], shade * bc * border, border) * ns, border);`,
  camouflage: `
  vec3 pos = (L + O) * exp(P[0]);
  if (txNoise(pos) >= 0.3) return vec4(C[0], 1.0);
  if (txNoise(pos.yzx) >= 0.2) return vec4(C[1], 0.66);
  if (txNoise(pos.zxy) >= 0.1) return vec4(C[2], 0.33);
  return vec4(C[3], 0.0);`,
  caustics: `
  vec3 pos = (L + O) * exp(P[0] - 1.0);
  vec3 t = sin(T * exp(P[1] - 1.0) + vec3(0.0, 2.0 * TX_PI / 3.0, 4.0 * TX_PI / 3.0));
  vec3 w = txWorley(pos + vec3(txVoronoi(pos + t.xyz), txVoronoi(pos + t.yzx), txVoronoi(pos + t.zxy)));
  float k = length(w) / sqrt(3.0);
  return vec4(k + (C[0] - 0.5) * 2.0, clamp(k, 0.0, 1.0));`,
  circleDecor: `
  vec3 pos = (L + O) * exp(P[0] / 4.0);
  float k1 = txVoronoi(pos), k2 = txVoronoi(pos * 2.0), k3 = txVoronoi(pos * (P[1] * 4.0 + 2.0)) * 2.0;
  float cs = txNoise(pos) / 2.0 + 1.0;
  float b = max(P[3], 0.001);
  float k = smoothstep(-b, b, sin(clamp(min(k1, min(k2, k3)), 0.0, 1.0) * exp(P[2] + 2.0) * cs * TX_PI));
  return vec4(mix(C[0], C[1], 1.0 - k), k);`,
  circles: `
  float angle = acos(clamp(L.y, -1.0, 1.0)) * 20.0;
  float x = angle / 3000.0 * exp(P[0] - 1.0);
  float k = 0.0;
  for (int n = 0; n <= 10; n++) { float fn = float(n); k += sin(x * pow(2.0, fn) - TX_PI * fn / 2.0) * (-fn * (fn + 1.0) / 2.0); }
  k = clamp(k / 200.0, -2.0, 2.0);
  vec3 H = txToHsl(C[0]);
  float hue = mod(H.x + k * P[1], 1.0) * 10.0;
  float hi = floor(hue), hf = hue - hi;
  hf = hf < 0.5 ? pow(hf, 1.5) : pow(hf, 1.0 / 1.5);
  return vec4(txHsl(vec3((hi + hf) / 10.0, H.yz)), (k + 2.0) / 4.0);`,
  clouds: `
  vec3 pos = (L + O) * exp(P[0] / 1.5 - 0.5);
  float k = clamp(txFractal(pos, 4.0) + mix(-0.5, 1.5, P[1]), 0.0, 1.0);
  return vec4(mix(C[1], C[0], k), k);`,
  concrete: `
  vec3 pos = (L + O) * exp(P[0] / 2.0 + 2.0);
  float k = pow(abs(txNoise(pos, 0.5, 0.5)), mix(10.0, 0.5, P[1]));
  return vec4(-100.0, -100.0, -100.0, clamp(k, 0.0, 1.0));`,
  cork: `
  vec3 pos = (L + O) * exp(P[0] / 1.5 + 1.0);
  vec3 mid = floor(pos + 0.5), minCell = mid;
  float minDist = 1.0, st = 1.0 / exp(P[1]);
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) for (int l = 0; l < 3; l++) {
    vec3 cell = mid + vec3(float(i), float(j), float(l)) - 1.0;
    float d = distance(pos, cell + txVnoise(cell)) + txNoise(pos + cell, st, 0.0);
    if (d < minDist) { minDist = d; minCell = cell; }
  }
  float n = txNoise(minCell * TX_PI, 0.5, 0.5);
  float r = txNoise(pos * 12.0);
  r = r * r * r + txNoise(pos * 40.0, 1.0 / 3.0, 0.0);
  float k = n + r * P[2];
  return vec4(mix(C[0], C[1], k), clamp(k, 0.0, 1.0));`,
  crumpled: `
  vec3 pos = (L + O) * exp(P[0] - 0.5);
  for (int i = 0; i < 4; i++) pos += vec3(txNoise(pos), txNoise(pos.yzx), txNoise(pos.zxy)) * P[1];
  float k = clamp((txNoise(pos) + 1.0) / 2.0, 0.0, 1.0);
  return vec4(C[0] * (1.0 - abs(k * 2.0 - 1.0)) + pow(C[1] * k, vec3(2.0)) + C[2] * pow(1.0 - k, 2.0), k);`,
  dalmatian: `
  vec3 pos = (L + O) * exp(P[0]) - 1000.0;
  float k = 1.0, d = (1.5 - P[1]) * 2.0, cnt = P[1] * 5.0 + 5.0;
  for (int i = 0; i < 12; i++) {
    if (float(i) >= cnt) break;
    k *= 1.0 - clamp(pow(abs(txNoise(pos)), d) * 100.0 - 50.0, 0.0, 1.0); pos *= 1.01;
    k *= 1.0 - clamp(pow(abs(txNoise(pos.yzx)), d) * 100.0 - 50.0, 0.0, 1.0); pos *= 1.01;
    k *= 1.0 - clamp(pow(abs(txNoise(pos.zxy)), d) * 100.0 - 50.0, 0.0, 1.0); pos *= 1.01;
  }
  k = clamp(k, 0.0, 1.0);
  return vec4(mix(C[1], C[0], k), 1.0 - k);`,
  entangled: `
  float xs = exp(P[0] / 2.0);
  vec3 pos = L + O;
  float k = -10000.0;
  for (int i = 0; i < 20; i++) { if (float(i) >= P[1]) break; k = max(k, sin(txNoise(pos * xs) * 3.0 * TX_PI)); xs *= 1.2; }
  k = (1.0 - pow(abs(k), 5.0)) * 6.0;
  return vec4(clamp(mix(C[0], C[1], k), 0.0, 1.0), 1.0 - clamp(k, 0.0, 1.0));`,
  fordite: `
  vec3 pos = (L + O) * exp(P[0]);
  float n = txNoise(pos);
  float k = txNoise(vec3(n, n * 2.0, n * 3.0));
  return vec4(txHsl(vec3(k, 1.0, sin(k * TX_PI * 4.0) * 0.5 + 0.5)) + C[0], k * 0.5 + 0.5);`,
  grid: `
  vec2 uv = txEquirect(normalize(L));
  float xa = 2.0;
  float a = uv.x * xa * TX_PI, b = uv.y * TX_PI;
  float aTo = floor(uv.x * P[0] + 0.5) / P[0] * xa * TX_PI, bTo = floor(uv.y * P[1] + 0.5) / P[1] * TX_PI;
  float ang = min(abs(a - aTo) * sin(b), abs(b - bTo));
  float th = min(xa * TX_PI / P[0], TX_PI / P[1]) * mix(0.9, 0.04, clamp(sqrt(P[2]), 0.0, 1.0)) * 0.5;
  float k = 1.0 - smoothstep(th - 0.002, th + 0.002, ang);
  return vec4(mix(C[1], C[0], k), k);`,
  halftone: `
  // The original is a square grid of dots in screen pixels (screenCoordinate, spacing e^(5 − scale) px); here the grid
  // is laid on the part, seen from the front, sized like the demo sphere.
  vec2 q = vec2(L.x + O.x, L.y + O.y) * 90.0;
  float xs = exp(5.0 - P[0]), xr = P[1] / sqrt(2.0);
  float d = distance(q, floor(q / xs + 0.5) * xs);
  float k = 1.0 - smoothstep(xs * xr - fwidth(d), xs * xr, d);
  return vec4(mix(C[1], C[0], k), k);`,
  isolayers: `
  vec3 pos = (L + O) * exp(P[0] - 1.0);
  float depth = mix(40.0, 10.0, P[2]);
  float k = txNoise(pos, 1.2, 1.0) / 2.0;
  float i = clamp(floor(k * P[1] + 0.5) / P[1], 0.0, 1.0);
  float f = 1.0 - abs(pow(fract((k - 0.53 / P[1]) * P[1]) * pow(2.0, 1.0 / depth), depth) - 1.0);
  vec3 h = mix(txToHsl(C[1]), txToHsl(C[0]), i);
  h.z *= clamp(mix(1.0, i * 1.5, P[3]), 0.0, 1.0);
  return vec4(txHsl(h) - f, i);`,
  isolines: `
  vec3 pos = (L + O) * exp(P[0]);
  float k = (1.0 - sin(txNoise(pos, P[1], 0.0))) / 2.0;
  k = smoothstep(P[3] - P[2], P[3] + P[2], k);
  return vec4(mix(C[0], C[1], k), 1.0 - k);`,
  karst: `
  vec3 pos = (L + O) * exp(P[0]);
  vec3 p2 = pos + txNoise(pos * 2.0);
  float k = clamp(txNoise(p2) / txNoise(p2 * 1.01), 0.0, 2.0);
  k += txNoise(pos * 100.0) / 3.0;
  k += txNoise(pos * 2.0) / 2.0;
  return vec4(mix(C[1], C[0], k) * pow(max(k, 0.0), 0.1), clamp(k / 2.0, 0.0, 1.0));`,
  neon: `
  vec3 pos = L + O;
  float xs = exp(mix(-2.0, 2.0, P[0] / 4.0)), xt = exp(mix(1.5, 0.0, P[1]));
  vec3 col = C[3];
  float x = txNoise(pos), y = txNoise(pos.yzx), z = txNoise(pos.zxy);
  float k = pow(1.0 - sqrt(abs(txNoise(vec3(x, y, z) * xs))), 3.0);
  vec3 h = txToHsl(C[0]); col += txHsl(vec3(h.xy, h.z * k)) * xt;
  k = pow(1.0 - sqrt(abs(txNoise(vec3(y, z, x) * xs))), 3.0);
  h = txToHsl(C[1]); col += txHsl(vec3(h.xy, h.z * k)) * xt;
  k = pow(1.0 - sqrt(abs(txNoise(vec3(z, x, -y) * xs))), 3.0);
  h = txToHsl(C[2]); col += txHsl(vec3(h.xy, h.z * k)) * xt;
  return vec4(col, clamp(max(col.r, max(col.g, col.b)), 0.0, 1.0));`,
  perlin: `
  vec3 pos = (L + O) * exp(P[0]);
  float k = clamp(txNoise(pos) * 0.5 * exp(P[2]) + 0.5 + P[1], 0.0, 1.0);
  return vec4(mix(C[1], C[0], k), k);`,
  polka: `
  float cnt = pow(10.0, P[0]);
  vec3 v = normalize(L);
  float besti = ((1.0 - v.y) * cnt - 1.0) / 2.0;
  float span = max(10.0, sqrt(cnt));
  float mini = clamp(floor(besti - span), 0.0, cnt), maxi = clamp(floor(besti + span), 0.0, cnt);
  float dist = 1.0;
  for (int i = 0; i < 400; i++) {
    float j = mini + float(i);
    if (j >= maxi) break;
    float theta = mod(2.0 * TX_PI / 1.6180339887 * j, 2.0 * TX_PI);
    float phi = acos(1.0 - (2.0 * j + 1.0) / cnt);
    dist = min(dist, distance(v, txSpherical(phi, theta)));
  }
  float xs = exp(P[1] * 5.0 - 5.0), xb = max(pow(P[2], 4.0), 0.0005);
  float k = smoothstep(xs - xb, xs + xb, dist);
  return vec4(mix(C[0], C[1], k), 1.0 - k);`,
  processedWood: `
  float an = radians(P[3]);
  vec3 q = L + O;
  vec3 pl = vec3(q.x * cos(an) - q.y * sin(an), q.x * sin(an) + q.y * cos(an), q.z);
  float xs = P[0] / 2.0 + 1.0;
  vec3 pos = pl * exp(P[0]);
  float len = 1.0 / (P[1] + 5.0);
  float k = txNoise(pos * xs * vec3(1.0, len, len));
  k = k * ((txNoise(pos * vec3(25.0, 1.0, 1.0)) - 1.0) * 0.2);
  k = 1.0 - smoothstep(-0.3, 0.3, k + P[2] - 0.5);
  return vec4(mix(C[0], C[1], k), 1.0 - k);`,
  protozoa: `
  vec3 pos = (L + O) * exp(P[0] - 1.0);
  float n1 = 0.0, n2 = 0.0, xs = 2.0;
  float fat = (1.0 - (P[1] + 0.2)) * 60.0 + 30.0, dP = exp(P[2] / 2.0 + 0.5);
  for (int i = 0; i < 10; i++) {
    float r1 = (cos(clamp(txNoise(pos) * fat, -3.14, 3.14)) + 1.0) / 2.0;
    float r2 = (cos(clamp(txNoise(pos.yzx) * fat, -3.14, 3.14)) + 1.0) / 2.0;
    n1 += r1 * r2 * xs;
    n2 += max(r1, r2) * xs;
    pos = mix(pos * dP, vec3(0.0), 0.4);
    xs *= 0.9;
  }
  return vec4(clamp(mix(C[2], mix(C[0], C[1], n2 * 0.1), n1), 0.0, 1.0), clamp(n1, 0.0, 1.0));`,
  veins: `
  vec3 pos = (L + O) * exp(P[0] / 2.0 + 0.5);
  float k = txVoronoi(pos) + txVoronoi((pos + 100.0) * P[1]) * P[2] + txNoise(pos * 100.0) * P[2] * P[3];
  return vec4(mix(C[1], C[0], k), clamp(k, 0.0, 1.0));`,
  paving: `
  vec3 pos = (L + O) * exp(P[0]);
  vec3 w = txWorley(pos);
  float k = smoothstep(0.0, 1.0, pow(w.y - w.x, exp(P[1] * 3.0 - 3.0)));
  return vec4(mix(C[1], C[0], k), k);`,
  clay: `
  vec3 pos = (L + O) * exp(P[0] / 2.0);
  float k = pow(txVoronoi(pos + txNoise(pos) * P[1]) + 0.8, 5.0);
  k += sqrt(k);
  return vec4(-100.0, -100.0, -100.0, clamp(k * 0.05, 0.0, 1.0));`,
  eggs: `
  vec3 pos = (L + O) * exp(P[0]);
  float n = txVoronoi(pos);
  float wh = clamp(1.0 - pow(n + 1.0 - P[2], 8.0), -0.5, 1.0);
  float yo = clamp(pow(clamp(1.0 - pow(n + 1.0 - P[1], 18.0), 0.0, 1.0), 0.4), 0.0, 1.0);
  return vec4(clamp(mix(C[2], mix(C[1], C[0], yo), wh), 0.0, 1.0), clamp(wh, 0.0, 1.0) * 0.6 + yo * 0.4);`,
  rust: `
  vec3 pos = (L + O) * exp(P[0] / 4.0 - 1.0);
  float xa = P[2] * (txNoise(pos * (P[2] / 2.0 + 4.0)) + 4.0);
  float k = txNoise(pos);
  for (int i = 0; i < 10; i++) { if (float(i) >= P[1]) break; pos *= 2.0; k += txNoise(pos); }
  k -= abs(txNoise(pos * 2.0));
  k = sqrt(clamp(k - xa, 0.0, 15.0) * 1.25);
  k += P[3] * pow(abs(txNoise((L + O) * exp(P[0] + P[4] * 3.0 + 2.0))) + 0.1, 2.0);
  return vec4(mix(C[0], C[1], k), 1.0 - clamp(k, 0.0, 1.0));`,
  satin: `
  vec3 pos = L + O;
  float xs = exp(P[0] / 3.0);
  float k = pow(abs(txNoise(vec3(
    txNoise(vec3(pos.x * 2.0, pos.y, pos.z) * xs),
    txNoise(vec3(pos.x, pos.y * 2.0, pos.z) * xs),
    txNoise(vec3(pos.x, pos.y, pos.z * 2.0) * xs)) * xs)), 3.0) * 20.0;
  return vec4(clamp(mix(C[1], C[0], k), 0.0, 1.0), clamp(k, 0.0, 1.0));`,
  static: `
  // The original runs in screen pixels (screenCoordinate / e^scale); here it is fixed to the part, sized like the demo sphere.
  vec3 pos = (L + O) * 90.0 / exp(P[0]);
  float speed = exp((P[1] - 1.0) * 5.0);
  float t = floor(T / speed + 0.5) * speed;
  float k = min(txNoise(pos + txVnoise(vec3(sin(t))) * 1000.0), 1.0); // TSL clamp(0, 1, n) = min(1, n): no lower clamp
  k = clamp(k * 0.5 * exp(P[3]) + 0.5 + P[2], 0.0, 1.0);
  return vec4(mix(C[1], C[0], k), k);`,
  tiger: `
  float xs = P[0] / 2.0 + 1.0;
  vec3 pos = (L + O) * exp(xs);
  float len = 1.0 / (P[1] + 5.0), hairs = P[4] * 0.3;
  float k = txNoise(pos * xs * vec3(1.0, len, len));
  k += (txNoise(pos * vec3(25.0, 1.0, 1.0)) + 1.0) * hairs;
  float b = max(P[2], 0.001);
  k = 1.0 - smoothstep(-b, b, k + P[3] - 0.5);
  float n = smoothstep(-1.0, 0.5, L.y + hairs - 0.5);
  return vec4(mix(C[1], C[0], n) * k, 1.0 - k);`,
  smoke: `
  vec3 pos = (L + O) * exp(P[0] - 1.0);
  float t = T * exp(P[1] - 1.0);
  vec3 q = pos + vec3(
    txFractal(pos + vec3(1.0, sin(t), -1.0), 3.0),
    txFractal(pos + vec3(sin(t + 2.0 * TX_PI / 3.0), 1.0, -1.0), 3.0),
    txFractal(pos + vec3(1.0, -1.0, sin(t + 4.0 * TX_PI / 3.0)), 3.0));
  vec3 pp = txFractal3(q, P[2]);
  float k = 1.0 - pow(txVoronoi(pos + pp / 2.0), 4.0) * 4.0;
  return vec4(mix(C[1], C[0], clamp(k, 0.0, 1.0)), clamp(k, 0.0, 1.0));`,
  voronoi: `
  vec3 pos = (L + O) * exp(P[0] / 2.0 + 0.5);
  vec3 mid = floor(pos + 0.5), minCell = mid;
  float minDist = 1.0;
  for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) for (int l = 0; l < 3; l++) {
    vec3 cell = mid + vec3(float(i), float(j), float(l)) - 1.0;
    float d = distance(pos, cell + txVnoise(cell * 2.0 * TX_PI) / 2.0);
    if (d < minDist) { minDist = d; minCell = cell; }
  }
  float n = txNoise(minCell * TX_PI);
  float m = mix(minDist, (n + 1.0) / 2.0, P[1]);
  vec3 col = mix(C[0], C[1], m);
  vec3 rc = (sin(vec3(n * 16.8, n * 31.4159, n * 27.1828)) + 1.0) / 2.0;
  return vec4(mix(col, mix(col, rc, P[2]), P[2]), clamp(m, 0.0, 1.0));`,
  drops: `
  vec3 pos = (L + O) * exp(P[0] + 1.0);
  float k = clamp(txNoise(pos, 1.0, mix(1.5, 0.7, P[1])), 0.0, 1.0);
  k = sqrt(max(cos(k * TX_PI) + 1.0, 0.0)); // cos(π) + 1 can round below 0 → NaN (black) without the max
  return vec4(-100.0, -100.0, -100.0, k / 1.4142);`,
  watermelon: `
  vec3 pos = (L + O) * exp(P[0] / 4.0 + 2.0);
  vec2 uv = txEquirect(normalize(L));
  float a = uv.x * P[1] * 2.0 * TX_PI + txNoise(pos * vec3(1.0, 0.3, 1.0)) * 2.0;
  float k = (sin(a) + 0.5) / 2.0 * clamp(cos(mix(-TX_PI, TX_PI, uv.y)) + 1.2, 0.0, 1.0)
    + P[2] * 2.0 * txNoise(pos * 1.5) / 2.0 + P[2] * 2.0 * txNoise(pos * 4.0) / 6.0;
  k = clamp(mix(k, floor(k + 0.5), 0.75) + txNoise(pos * 2.0) * P[3] * 0.5 + txNoise(pos * 3.0) * P[3] + txNoise(pos * 15.0) * P[3] * 0.2, 0.0, 1.0);
  return vec4(mix(C[1], C[0], k), k);`,
  waves: `
  float xs = exp(P[0] - 1.0);
  vec3 pos = (L + O) * xs;
  float xt = T * exp(P[1]);
  vec3 pxz = vec3(pos.x, 0.0, pos.z) / 3.0;
  float fs = P[5] * ((txFractal(pos, P[3] / 2.0) / 2.0 + 1.0) / 2.0);
  float xh = P[4] / xs / 0.8;
  float w = L.y - P[2] + sin(txFractal(pxz, 1.0) * 2.0 * 3.14 + xt) / 2.0 * xh - (sin(txFractal(pos, P[3]) * 2.0 * 3.14 + xt * 2.0) - 1.0) / 5.0 * xh;
  w = clamp(smoothstep(0.5 - fs, 0.5 + fs + 0.0001, w), 0.0, 1.0);
  return vec4(mix(C[1], C[0], w), w);`,
  zebra: `
  vec3 pos = normalize(L);
  float ang = acos(clamp(dot(txSpherical(P[2], P[3]), pos), -1.0, 1.0));
  float sc = exp(P[0] + 1.0);
  float k = sin(ang * sc) - (P[1] - 0.5) * 2.0;
  k = clamp(k * 1000.0 / sc, -1.0, 1.0) * 0.5 + 0.5;
  return vec4(mix(C[1], C[0], k), k);`,
  stars: `
  vec3 pos = (L + O) * exp(P[0] / 2.0 + 3.0);
  float k = pow(abs(txNoise(pos)), 10.0) * 10.0 * exp(P[1] - 2.0);
  float dS = k > 0.1 ? P[2] * txNoise(pos) : 0.0;
  vec3 h = txToHsl(mix(C[1], C[0], k));
  return vec4(txHsl(vec3(h.x + dS, h.yz)), clamp(k, 0.0, 1.0));`,
  gasGiant: `
  float xs = P[0] / 2.0 + 1.0;
  vec3 pos = (L + O) * exp(xs);
  float xt = abs(P[1] * (txNoise(vec3(0.0, pos.y * 0.5, 0.0) + 1.0) + txNoise(vec3(0.0, pos.y, 0.0) + 1.0) * 0.5 + txNoise(vec3(1.0, pos.y * 2.0, 1.0) + 1.0) * 0.25) * 5.0);
  float spot = smoothstep(0.0, 1.0, pow((txNoise(pos / 4.0) + 1.0) / 2.0, 10.0) * 10.0);
  pos += vec3(txNoise(pos), txNoise(pos.yxz), txNoise(pos.yzx)) * xt * exp(spot * 2.0);
  float xb = (1.0 - pow(P[2], 0.2)) * (xt + 1.0);
  float k = txNoise(pos * vec3(0.0, xs, 0.0)) + txNoise(pos * vec3(1.0, 15.0, 1.0)) * xb;
  k = 1.0 - smoothstep(-1.0, 1.0, k - 0.5);
  float n = txNoise(vec3(0.0, pos.y * 0.75, 0.0)) + 1.0;
  vec3 h = txToHsl(mix(C[1], C[0], n));
  vec3 col = txHsl(vec3(h.x + txNoise(pos * vec3(0.0, xs, 0.0)) / 4.0, h.yz));
  col = mix(col, C[2], xt * 0.3);
  return vec4(col * k, k);`,
  photosphere: `
  float xs = exp(P[0] + 1.0);
  vec3 pos = L + O, v = pos;
  for (int i = 0; i < 6; i++) { v = txRotate(v, pos * xs); xs *= 1.1; }
  float k = (txNoise(v) + 1.0) / 2.0;
  return vec4(mix(C[1], C[0], k), k);`,
};

/** GLSL for one texture as `vec4 <name>(vec3 L, vec3 O, float P[10], vec3 C[4], float T)`. */
export function tslFunction(type: string, name: string): string {
  const body = BODY[type];
  if (!body) return `vec4 ${name}(vec3 L, vec3 O, float P[10], vec3 C[4], float T) { return vec4(-100.0, -100.0, -100.0, 0.0); }`;
  return `vec4 ${name}(vec3 L, vec3 O, float P[10], vec3 C[4], float T) {${body}\n}`;
}

/** Uniform values (10 params, 4 linear colors) for a pattern. */
export function tslUniforms(type: string, saved?: Record<string, number[]>, savedColors?: Record<string, string[]>, toLinear?: (hex: string) => [number, number, number]) {
  const v = tslValues(type, saved, savedColors);
  const P = new Array(10).fill(0);
  const C: [number, number, number][] = [[1, 1, 1], [0, 0, 0], [0.5, 0.5, 0.5], [0.2, 0.2, 0.2]];
  if (v) {
    v.params.forEach((x, i) => (P[i] = x));
    if (toLinear) v.colors.forEach((h, i) => (C[i] = toLinear(h)));
  }
  return { P, C };
}
