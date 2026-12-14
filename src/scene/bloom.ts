// Growing State: petals bend while they open and wilt (花瓣开放时弯曲、翻卷，凋谢时卷缩).
// A real opening flower is not a ring of flat petals turning outward: in the bud each petal is cupped (its edges
// curve in) and its tip is hooked in over the center; as it opens (2026-12-13, docs/GROWTH_RESEARCH.md §12) the parts of
// the blade let go one after another: first the edges flatten, then its foot leans out (assemble.ts), and the tip
// unbends last, each with a slow start and a slow end; when it wilts the edges roll in, the tip curls back and down and
// the blade crinkles. (The Codrops "Still" flowers get this from a Blender bloom baked to a vertex-animation texture;
// here it is done procedurally in the vertex shader, so it works on every petal shape the player draws.)
// Per copy: `aBloom` (the petal's own openness, 0 closed → 1 open, up to 1.08 overshoot, set by Plant.tsx
// <Instances>) and `aWither` (wither.ts). At aBloom = 1 and aWither = 0 the petal is exactly as designed, so the
// finished plant does not change.
// Blade space (plant/blade.ts): length along +X, width along Z, front face +Y (toward the flower's center).
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";

const VERT_HEAD = /* glsl */ `
uniform float uBlLen;
uniform vec3 uBlHabit; // flowering habit (plant/habit.ts): bud cup, bud hook, opening flick; 1 = default
uniform vec2 uBlFold; // the bud's folding (plant/budForm.ts): roll across the width (unroll), pleats (unpleat); 0 = none
#if defined(USE_INSTANCING) && !defined(ATTR_WITHER)
#define ATTR_WITHER
attribute float aWither;
#endif
#if defined(USE_INSTANCING) && !defined(ATTR_BLOOM)
#define ATTR_BLOOM
attribute float aBloom;
#endif
// edges still curled in (1 in the bud → 0), opened past the design (0 → 1 at 1.08), wilt (0 → 1), tip still hooked in (1 → 0)
vec4 blState() {
#ifdef USE_INSTANCING
  // a tip that curls back (lily) lets go earlier
  return vec4(1.0 - smoothstep(0.02, 0.8, aBloom), clamp((aBloom - 1.0) * 12.5, 0.0, 1.0), clamp(aWither, 0.0, 1.0),
    1.0 - smoothstep(0.22, 1.0 - 0.08 * min(uBlHabit.z, 3.0), aBloom));
#else
  return vec4(0.0);
#endif
}
// Cup across the width: edges lift toward the front, more toward the tip.
float blCup(vec4 st) { return st.x * 2.2 * uBlHabit.x + st.z * 1.6; }
// Bend along the length: the angle at distance a (0 base → 1 tip) is blBend·a², so the blade's own direction turns
// by blBend + atan(2·blBend) at the tip: ≈ 70° inward in the bud (tips meet over the center), ≈ 20° back at
// full-bloom overshoot, ≈ 75° back and down when wilting.
float blBend(vec4 st) { return st.w * 0.55 * uBlHabit.y - st.y * 0.15 * uBlHabit.z - st.z * 0.6; }
vec2 blRot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
`;

// Normals: tilt by the cup's slope across the width, then turn with the bend's tangent (θ + atan(2θ) for θ = k·a²).
const NORMAL_MAIN = /* glsl */ `
{
  vec4 st = blState();
  if (st.x + st.y + st.z + st.w > 0.001) {
    float L = max(uBlLen, 1e-4);
    float a = clamp(position.x / L, 0.0, 1.2);
    float zs = position.z / L;
    objectNormal.z -= 2.0 * blCup(st) * zs * (0.4 + a) * objectNormal.y;
    float th = blBend(st) * a * a;
    objectNormal.xy = blRot(objectNormal.xy, th + atan(2.0 * th));
    objectNormal = normalize(objectNormal);
  }
}
`;

const VERT_MAIN = /* glsl */ `
{
  vec4 st = blState();
  if (st.x + st.y + st.z + st.w > 0.001) {
    float L = max(uBlLen, 1e-4);
    float a = clamp(transformed.x / L, 0.0, 1.2);
    float zs = transformed.z / L;
    transformed.y += blCup(st) * L * zs * zs * (0.4 + a);
    transformed.z *= 1.0 - 0.3 * st.x - 0.3 * st.z;
    // The bud's folding, undone as it opens: pleats across the width smooth out (datura), a rolled tube unrolls (calla).
    float pl = uBlFold.y * st.x;
    if (pl > 0.001) {
      transformed.y += pl * 0.07 * L * (abs(fract(zs * 7.0 + 0.25) * 2.0 - 1.0) - 0.5) * (0.3 + a);
      transformed.z *= 1.0 - 0.35 * pl;
    }
    float rl = uBlFold.x * st.x;
    if (rl > 0.001) {
      float k = rl * 9.0;
      float ph = zs * k;
      transformed.y += (1.0 - cos(ph)) / k * L;
      transformed.z = sin(ph) / k * L;
    }
    // Unfurling: a ripple runs from base to tip while the petal opens, gone once it is open.
    float o = 1.0 - st.x;
    transformed.y += 4.0 * o * st.x * 0.025 * L * sin(a * 9.0 - o * 6.0) * abs(zs) * 2.5;
    // Wilting: the blade crinkles.
    transformed.y += st.z * 0.04 * L * sin(a * 23.0 + zs * 31.0) * sin(zs * 17.0 + a * 7.0);
    // Bend about the base, more toward the tip (a spiral curl that keeps the length).
    transformed.xy = blRot(transformed.xy, blBend(st) * a * a);
  }
}
`;

/** Adds the opening / wilting bend to a petal material. `length` = petal length. */
export function applyBloom(material: THREE.Material, length: number) {
  if (!canWither(material)) return; // same material kinds as wither.ts
  const uLen = { value: length };
  const uHabit = { value: new THREE.Vector3(1, 1, 1) };
  const uFold = { value: new THREE.Vector2(0, 0) };
  material.userData.bloomHabit = uHabit;
  material.userData.bloomFold = uFold;
  patchShader(material, "bloom", (shader) => {
    shader.uniforms.uBlLen = uLen;
    shader.uniforms.uBlHabit = uHabit;
    shader.uniforms.uBlFold = uFold;
    shader.vertexShader = (VERT_HEAD + shader.vertexShader)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${NORMAL_MAIN}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
  });
}

/** Sets the flowering habit's bud cup / bud hook / opening flick (plant/habit.ts) on petal materials. */
export function setBloomHabit(materials: (THREE.Material | null)[], cup: number, hook: number, flick: number, roll = 0, pleat = 0) {
  for (const m of materials) {
    (m?.userData.bloomHabit as { value: THREE.Vector3 } | undefined)?.value.set(cup, hook, flick);
    (m?.userData.bloomFold as { value: THREE.Vector2 } | undefined)?.value.set(roll, pleat);
  }
}
