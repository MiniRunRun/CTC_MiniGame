// Ground 土地 (realistic materials): real relief + a procedural soil shader, nothing downloaded.
// Built like a real seed bed seen up close, in layers (docs/GROWTH_RESEARCH.md §11):
//   relief  the mesh rises and falls a little (fbm, ±1 cm near the plant, more far away) and the soil is heaped
//           into a low loose mound around the stem, as when something was planted there
//   macro   (~0.5 m) drier pale soil, darker humus, patches of moss
//   crumbs  (~8 mm and ~3 mm) Voronoi soil aggregates, rounded, each its own shade, dark gaps between them
//   grains  (~2 mm) light sand grains, dark grit, an occasional pale fleck; faded out where they would flicker
//   damp    darker and less rough near the stem (watered) and in hollows
//   bump    the clods and grains tilt the normal (screen-space derivatives, as leafLook.ts), so the low sun rakes them
// Hash is the sin-free one by Dave Hoskins, so it stays stable at large world coordinates.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";

/** 2D value noise in JS (same idea as the shader), for the mesh relief. */
function hash2(x: number, y: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise2(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Ground height (m) at x, z: gentle fbm relief growing with distance, and a low mound of loose soil at the stem. */
export function groundHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let n = 0, amp = 1, f = 1.3, sum = 0;
  for (let o = 0; o < 4; o++) {
    n += (noise2(x * f + 17, z * f + 5) - 0.5) * amp;
    sum += amp;
    amp *= 0.5;
    f *= 2.1;
  }
  n /= sum;
  const relief = n * (0.02 + 0.06 * THREE.MathUtils.smoothstep(r, 0.3, 4)); // calm near the plant
  const mound = 0.009 * Math.exp(-Math.pow(r / 0.07, 2)) + 0.003 * Math.exp(-Math.pow(r / 0.16, 2));
  return relief * THREE.MathUtils.smoothstep(r, 0.04, 0.25) + mound;
}

/**
 * Ground mesh (plant space, y up): a polar grid whose rings are dense at the stem and spread out with distance, so
 * the mound is smooth and the far ground cheap. Has "aDamp"-free plain position / normal / uv.
 */
export function makeGroundGeometry(radius: number): THREE.BufferGeometry {
  const seg = 128;
  const rings: number[] = [0];
  for (let r = 0.004; r < radius; r *= 1.075) rings.push(r);
  rings.push(radius);
  const pos: number[] = [];
  const uv: number[] = [];
  for (const r of rings) {
    for (let k = 0; k < seg; k++) {
      const a = (k / seg) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, groundHeight(x, z), z);
      uv.push(x, z);
      if (r === 0) break; // one center vertex
    }
  }
  const idx: number[] = [];
  // Center fan.
  for (let k = 0; k < seg; k++) idx.push(0, 1 + ((k + 1) % seg), 1 + k);
  for (let i = 1; i < rings.length - 1; i++) {
    const a0 = 1 + (i - 1) * seg, b0 = 1 + i * seg;
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      idx.push(a0 + k, a0 + k1, b0 + k, b0 + k, a0 + k1, b0 + k1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const VERT_HEAD = /* glsl */ `
varying vec3 vGrW; // world position
`;
const VERT_MAIN = /* glsl */ `
vGrW = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const FRAG_HEAD = /* glsl */ `
varying vec3 vGrW;
float grH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 grH2(vec2 p) { return vec2(grH(p), grH(p + 19.19)); }
float grN(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(grH(i), grH(i + vec2(1, 0)), f.x), mix(grH(i + vec2(0, 1)), grH(i + vec2(1, 1)), f.x), f.y);
}
float grFbm(vec2 p) { return grN(p) * 0.5 + grN(p * 2.07 + 3.1) * 0.3 + grN(p * 4.3 + 7.7) * 0.2; }
// Voronoi: x = distance to the nearest cell center, y = gap to the second (≈ 0 on a crack), z = cell id.
vec3 grCells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = vec2(x, y);
    vec2 o = c + grH2(i + c) * 0.85 - f;
    float d = dot(o, o);
    if (d < d1) { d2 = d1; d1 = d; id = grH(i + c + 5.0); } else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}
uniform float uGrWhite; // white world: the soil turns white plaster, keeping its relief as soft shading
float grHeight; // soil height detail (m), set in GR_COLOR, read by GR_BUMP
float grDamp;
`;

// After <color_fragment>: the soil's color.
const GR_COLOR = /* glsl */ `
{
  vec2 p = vGrW.xz;
  float r = length(p);
  float macro = grFbm(p * 2.0);
  float moss = smoothstep(0.58, 0.72, grFbm(p * 1.3 + 11.0)) * smoothstep(0.12, 0.5, r) // not on the fresh mound
             * smoothstep(0.3, 0.6, grN(p * 35.0));  // broken into cushions
  // Damp: watered around the stem, and in hollows of the relief.
  grDamp = clamp(0.85 * (1.0 - smoothstep(0.05, 0.28, r)) + smoothstep(0.004, -0.02, vGrW.y) * 0.5 + (grN(p * 3.0) - 0.5) * 0.3, 0.0, 1.0);
  vec3 dry = vec3(0.32, 0.235, 0.155), humus = vec3(0.12, 0.085, 0.06), mossC = vec3(0.14, 0.2, 0.06);
  vec3 c = mix(humus, dry, smoothstep(0.3, 0.75, macro));
  // Crumbs: loose soil is made of small rounded aggregates (~8 mm, with finer ~3 mm ones between), each its own
  // shade, with dark gaps where they don't touch — not plates with a crack network (that reads as dried mud).
  vec3 c1 = grCells(p * 120.0);
  vec3 c2 = grCells(p * 320.0 + 4.1);
  float n1 = 1.0 - smoothstep(0.15, 0.6, fwidth(p.x * 120.0)); // fade before it flickers
  float n2 = 1.0 - smoothstep(0.15, 0.6, fwidth(p.x * 320.0));
  float k1 = (1.0 - smoothstep(0.32 + 0.25 * c1.z, 0.55 + 0.25 * c1.z, c1.x)) * n1;
  float k2 = (1.0 - smoothstep(0.3, 0.5, c2.x)) * n2;
  float gap = (1.0 - max(k1, k2 * 0.85)) * max(n1, n2 * 0.7);
  float dome = k1 * (1.0 - c1.x * c1.x);
  c *= 1.0 + (c1.z - 0.5) * 0.4 * k1 + (c2.z - 0.5) * 0.25 * k2 * (1.0 - k1); // each crumb its own shade
  c *= mix(1.0, 0.5, gap);                 // shadowed gaps between crumbs
  c *= 0.92 + 0.16 * dome;                 // rounded tops lighter
  // Grains: sand, grit, pale flecks.
  vec2 gp = p * 450.0;
  vec2 gi = floor(gp);
  float g = grH(gi), gd = length(fract(gp) - 0.5 - (grH2(gi) - 0.5) * 0.4);
  float gNear = 1.0 - smoothstep(0.2, 0.7, fwidth(gp.x));
  float grain = (1.0 - smoothstep(0.18, 0.32, gd)) * gNear;
  c = mix(c, vec3(0.55, 0.47, 0.36), grain * step(0.82, g) * 0.8);   // sand
  c = mix(c, vec3(0.05, 0.04, 0.035), grain * step(g, 0.12) * 0.7);  // grit
  c = mix(c, vec3(0.75, 0.72, 0.66), grain * step(0.985, g));        // pale fleck
  c = mix(c, mossC * (0.8 + 0.4 * grN(p * 60.0)), moss * 0.85);
  c *= 1.0 - 0.45 * grDamp;                // wet soil is darker
  c = mix(c, vec3(0.9) * mix(0.84, 1.0, clamp(dot(c, vec3(0.3, 0.59, 0.11)) * 4.5, 0.0, 1.0)), uGrWhite);
  grDamp *= 1.0 - uGrWhite;
  diffuseColor.rgb = c;
  grHeight = dome * 0.0022 + k2 * (1.0 - k1) * (1.0 - c2.x * c2.x) * 0.0009 - gap * 0.0012 + grain * 0.0005 * gNear + moss * grN(p * 90.0) * 0.002;
}
`;

const GR_ROUGH = /* glsl */ `
roughnessFactor = mix(0.97, 0.6, grDamp);
`;

const GR_BUMP = /* glsl */ `
{
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(grHeight) * r1 + dFdy(grHeight) * r2);
  normal = normalize(abs(det) * normal - grad);
}
`;

/**
 * Turns a MeshStandardMaterial into the soil (world-space, so it never tiles). `white` 0 – 1 turns it into white
 * plaster for the white world (material.userData.soilWhite holds the uniform, to change it without a recompile).
 */
export function applySoil(material: THREE.MeshStandardMaterial, white = 0) {
  const uGrWhite = { value: white };
  material.userData.soilWhite = uGrWhite;
  patchShader(material, "soil", (shader) => {
    shader.uniforms.uGrWhite = uGrWhite;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${GR_COLOR}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${GR_ROUGH}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${GR_BUMP}`);
  });
}
