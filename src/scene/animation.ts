// Animation (动画): motion added on top of ANY material (natural, pearl, dream, glitch).
// Each part picks ONE motion (AnimationSpec.type) that moves only that part, with an amount and speed:
//   sway    摇摆 → the part bends back and forth from where it's attached (blades flutter from the base,
//                  the stem bends from the ground)
//   pulse   呼吸 → the part grows and shrinks a little around where it's attached
//   glitch  故障 → the screen is cut into horizontal bands; some bands jump sideways (tearing), in steps
//   pattern 图案流动 → the material's own pattern moves (dream bands flow, glitch blocks/grain re-roll);
//                  handled in Plant.tsx by driving the material's uTime, not here
// How: patchShader (material.onBeforeCompile) injects a few lines into three.js' shader chunks (`#include <common>`,
// `<begin_vertex>`, `<project_vertex>`), which exist in MeshStandardMaterial, MeshMatcapMaterial and our own
// ShaderMaterials alike. Each copy (instance) gets its own phase from its position, so petals don't move in sync.
// Two things act on the whole plant (PlantMotion), on top of each part's own motion:
//   - the stem's motion is carried by everything attached to it: each copy of a part has an `anchor` attribute
//     (its attach point on the stem, from assemble.ts) and moves rigidly by exactly what the stem does there —
//     the stem's sway offset at that height, and the stem's glitch jump in the screen band the anchor is in.
//     So when the stem tears, the leaf on that spot jumps with it.
//   - whole-plant glitch 整体故障 (spec.plantAnimation): one set of tearing bands shared by every part, so the
//     plant tears as one picture. A part's own glitch uses its own random bands (seeded per part).
//   - wind 风 (spec.plantAnimation.wind, on by default so a plant is never frozen), after VegetationGeneratorThreeJS
//     wind.ts: a gust wave runs along the wind direction (0.3 → 1 pressure, squared so gusts are short); the stem
//     leans downwind from the ground with it, plus a little flutter (everything attached follows, like sway);
//     every blade (leaf, petal, sepal) is a hinge at its base: it flaps by the wind pressure on its face (wind
//     direction · blade normal, so edge-on blades barely move) plus its own detuned flutter, clamped so it swings
//     away more than toward the wind, and twists a little along its length.
// Shadows don't follow the motion (the shadow pass uses three's own depth material).
import * as THREE from "three";
import { WIND_DEFAULT, type AnimationSpec, type PlantAnimationSpec } from "../plant/spec";
import { HASH } from "./glsl";
import { patchShader } from "./shaderPatch";

/** How the part is shaped, which decides how sway bends it. */
export type AnimKind = "stem" | "blade" | "blob";
const KIND = { stem: 0, blade: 1, blob: 2 } as const;

export interface AnimUniforms {
  uAnTime: { value: number };
  uAnSway: { value: number };
  uAnPulse: { value: number };
  uAnGlitch: { value: number };
  uAnBand: { value: number };
  uAnSize: { value: number };
  uAnRes: { value: THREE.Vector2 };
  uAnPlantTime: { value: number };
  uAnStemSway: { value: number };
  uAnStemLen: { value: number };
  uAnSeed: { value: number };
  uAnWTime: { value: number };
  uAnWGlitch: { value: number };
  uAnWBand: { value: number };
  uAnSGlitch: { value: number };
  uAnSBand: { value: number };
  uWdAmt: { value: number };
  uWdDir: { value: THREE.Vector3 };
  uWdTime: { value: number };
}

/** What acts on the whole plant (see top of file). */
export interface PlantMotion {
  stemSway: number; // the stem's sway amount (0 = none), followed by every non-stem part
  stemGlitch: number; // the stem's glitch amount (0 = none), followed by every non-stem part
  stemGlitchBlock: number;
  stemSpeed: number;
  stemLength: number;
  whole: PlantAnimationSpec; // whole-plant glitch
}

const HEADER = /* glsl */ `
uniform float uAnTime, uAnSway, uAnPulse, uAnGlitch, uAnBand, uAnSize, uAnPlantTime, uAnStemSway, uAnStemLen, uAnSeed;
uniform float uAnWTime, uAnWGlitch, uAnWBand, uAnSGlitch, uAnSBand;
uniform vec2 uAnRes;
uniform float uWdAmt, uWdTime;
uniform vec3 uWdDir; // world space, horizontal unit vector the wind blows toward
// The wind in the plant's own space: turned by the plant's model matrix (in a garden batch, the copy's plant), so
// every plant sways the same world way however it is turned (owner, 2026-12-09: the garden's wind direction dial).
vec3 anWd() {
  vec3 d = transpose(mat3(modelMatrix)) * uWdDir;
  d.y = 0.0;
  float l = length(d);
  return l > 1e-5 ? d / l : vec3(1.0, 0.0, 0.0);
}
#define uWdDir anWd()
${HASH}
vec2 anRot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
// Gust pressure (0.3 → 1) at plant-space point p: a wave travelling downwind.
float anGust(vec3 p) {
  float w = 0.5 + 0.5 * sin(uWdTime * 1.1 - dot(p, uWdDir) * 1.6);
  return 0.3 + 0.7 * w * w;
}
// The stem's wind offset for bend weight h (0 at the ground → 1 at the top, already squared).
vec3 anStemWind(float h) {
  float lean = uWdAmt * anGust(vec3(0.0));
  float flut = (sin(uWdTime * 2.1) * 0.6 + sin(uWdTime * 3.7 + 1.3) * 0.4) * uWdAmt;
  vec3 side = vec3(-uWdDir.z, 0.0, uWdDir.x);
  return (uWdDir * (lean * 0.12 + flut * 0.015) + side * sin(uWdTime * 1.6 + 0.7) * uWdAmt * 0.02) * uAnStemLen * h;
}
// The stem's sway offset at plant-space height y (same formula as the stem itself, ANIM_KIND 0 in MOVE).
vec3 anStemSway(float y) {
  float h = clamp(y / uAnStemLen, 0.0, 1.0); h *= h;
  vec3 o = vec3(uAnStemSway * 0.12 * uAnStemLen * h * sin(uAnPlantTime * 1.3), 0.0,
              uAnStemSway * 0.08 * uAnStemLen * h * sin(uAnPlantTime * 1.7 + 1.0));
  #ifdef ANIM_WIND
    o += anStemWind(h);
  #endif
  return o;
}
#if defined(ANIM_WIND) && ANIM_KIND == 1
// A blade's hinge angles (flap about its width axis Z, twist about its length X) at blade-space point p.
vec2 anBladeWind(vec3 p) {
  vec3 ip = vec3(0.0);
  mat3 r = mat3(1.0);
  #ifdef USE_INSTANCING
    ip = instanceMatrix[3].xyz;
    r = mat3(instanceMatrix);
  #endif
  float ph = dot(ip, vec3(17.1, 31.7, 11.3));
  vec3 wl = normalize(transpose(r) * uWdDir); // wind in blade space (its face normal is +Y)
  float s = uWdAmt * anGust(ip);
  float flut = sin(uWdTime * 4.6 + ph) + 0.5 * sin(uWdTime * 7.3 + ph * 1.7);
  float flap = clamp(wl.y * s * 0.9 + flut * s * 0.35, -0.45, 0.85);
  float twist = sin(uWdTime * 3.1 + ph * 2.3) * s * 0.3;
  float a = clamp(p.x / uAnSize, 0.0, 1.0);
  return vec2(flap * (0.6 + 0.4 * a), twist * a); // bends a little more toward the tip
}
#endif
#ifdef ANIM_FOLLOW
  attribute vec3 anchor; // where this copy is attached to the stem (plant space)
#endif
`;

// After <begin_vertex>: `transformed` is the vertex in the part's own space (attach point = origin).
const MOVE = /* glsl */ `
{
  vec3 anIp = vec3(0.0);
  #ifdef USE_INSTANCING
    anIp = instanceMatrix[3].xyz;
  #endif
  float anPh = dot(anIp, vec3(17.1, 31.7, 11.3));
  #if ANIM_KIND != 0
    transformed *= 1.0 + uAnPulse * 0.15 * sin(uAnTime * 2.0 + anPh);
  #else
    // stem: a bulge travels up the tube (pushed out along the surface normal, so curved stems stay in place)
    transformed += objectNormal * uAnPulse * 0.01 * max(sin(uAnTime * 2.0 - position.y * 6.0), 0.0);
  #endif
  float anW;
  #if ANIM_KIND == 0
    anW = clamp(position.y / uAnSize, 0.0, 1.0); anW *= anW;
    transformed.x += uAnSway * 0.12 * uAnSize * anW * sin(uAnTime * 1.3);
    transformed.z += uAnSway * 0.08 * uAnSize * anW * sin(uAnTime * 1.7 + 1.0);
    #ifdef ANIM_WIND
      transformed += anStemWind(anW);
    #endif
  #elif ANIM_KIND == 1
    anW = clamp(position.x / uAnSize, 0.0, 1.0); anW *= anW;
    transformed.y += uAnSway * 0.35 * uAnSize * anW * sin(uAnTime * 3.0 + anPh);
    #ifdef ANIM_WIND
      vec2 anWd = anBladeWind(position);
      transformed.xy = anRot(transformed.xy, anWd.x);
      transformed.yz = anRot(transformed.yz, anWd.y);
    #endif
  #else
    anW = clamp(length(position) / uAnSize, 0.0, 1.0);
    transformed.x += uAnSway * 0.15 * uAnSize * anW * sin(uAnTime * 3.0 + anPh);
    transformed.z += uAnSway * 0.10 * uAnSize * anW * sin(uAnTime * 2.3 + anPh * 1.3);
  #endif
}
`;

// After <beginnormal_vertex>: blades turn their normals with the wind hinge (lighting follows the flap).
const WIND_NORMAL = /* glsl */ `
#if defined(ANIM_WIND) && ANIM_KIND == 1
{
  vec2 anWd = anBladeWind(position);
  objectNormal.xy = anRot(objectNormal.xy, anWd.x);
  objectNormal.yz = anRot(objectNormal.yz, anWd.y);
}
#endif
`;

// After <project_vertex>: move rigidly with the stem at the anchor point (sway offset, then the stem's glitch jump
// in the anchor's screen band — the same band/seed/time test the stem's own TEAR_PART uses, seed 1 = stem).
const FOLLOW = /* glsl */ `
{
  vec3 anO = anStemSway(anchor.y);
  mvPosition.xyz += (modelViewMatrix * vec4(anO, 0.0)).xyz;
  gl_Position = projectionMatrix * mvPosition;
  #ifdef ANIM_STEM_GLITCH
    vec4 anC = projectionMatrix * modelViewMatrix * vec4(anchor + anO, 1.0);
    float anSt = floor(uAnPlantTime * 10.0);
    float anB = floor((anC.y / anC.w * 0.5 + 0.5) * uAnRes.y / uAnSBand) + 101.0;
    if (hash21(vec2(anB, anSt)) < uAnSGlitch * 0.5) {
      gl_Position.x += (hash21(vec2(anB + 7.0, anSt)) - 0.5) * uAnSGlitch * 0.6 * gl_Position.w;
    }
  #endif
}
`;

// After <project_vertex> (and FOLLOW): glitch tearing in screen space. Some horizontal screen bands jump sideways
// for one time step. The part's own glitch is seeded per part; the whole-plant one is the same for all parts.
function tear(amount: string, band: string, time: string, seed: string) {
  return /* glsl */ `
{
  float anSt = floor(${time} * 10.0);
  float anY = (gl_Position.y / gl_Position.w * 0.5 + 0.5) * uAnRes.y;
  float anB = floor(anY / ${band}) + ${seed} * 101.0;
  if (hash21(vec2(anB, anSt)) < ${amount} * 0.5) {
    gl_Position.x += (hash21(vec2(anB + 7.0, anSt)) - 0.5) * ${amount} * 0.6 * gl_Position.w;
  }
}
`;
}
const TEAR_PART = tear("uAnGlitch", "uAnBand", "uAnTime", "uAnSeed");
const TEAR_WHOLE = tear("uAnWGlitch", "uAnWBand", "uAnWTime", "0.0");

const SEED = { stem: 1, leaves: 2, petals: 3, center: 4, sepals: 5, fruit: 6 } as const;

/**
 * Adds the motion to `material` (if any). `size` = the part's length (blade length, stem length…), so the
 * motion scales with the part. `follow` = this part follows the stem's sway (false for the stem itself).
 * The uniforms go into material.userData.anim; Plant.tsx updates time/resolution.
 */
export function applyAnimation(
  material: THREE.Material,
  a: AnimationSpec,
  part: keyof typeof SEED,
  kind: AnimKind,
  size: number,
  plant: PlantMotion,
  follow: boolean,
) {
  const amt = (t: AnimationSpec["type"]) => (a.type === t ? a.amount : 0);
  const sway = amt("sway"), pulse = amt("pulse"), glitch = amt("glitch");
  const w = { ...WIND_DEFAULT, ...plant.whole };
  const wind = w.wind;
  const followStem = follow && (plant.stemSway > 0 || plant.stemGlitch > 0 || wind > 0);
  const stemGlitch = followStem && plant.stemGlitch > 0;
  const whole = plant.whole.glitch > 0;
  if (sway + pulse + glitch === 0 && !followStem && !whole && wind === 0) return;
  const dir = THREE.MathUtils.degToRad(w.windDir);
  const band = (b: number) => (6 + b * 90) * (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1);
  const u: AnimUniforms = {
    uAnTime: { value: 0 },
    uAnSway: { value: sway },
    uAnPulse: { value: pulse },
    uAnGlitch: { value: glitch },
    uAnBand: { value: band(a.glitchBlock) },
    uAnSize: { value: Math.max(size, 1e-3) },
    uAnRes: { value: new THREE.Vector2(1, 1) },
    uAnPlantTime: { value: 0 },
    uAnStemSway: { value: followStem ? plant.stemSway : 0 },
    uAnStemLen: { value: Math.max(plant.stemLength, 1e-3) },
    uAnSeed: { value: SEED[part] },
    uAnWTime: { value: 0 },
    uAnWGlitch: { value: plant.whole.glitch },
    uAnWBand: { value: band(plant.whole.glitchBlock) },
    uAnSGlitch: { value: plant.stemGlitch },
    uAnSBand: { value: band(plant.stemGlitchBlock) },
    uWdAmt: { value: wind },
    uWdDir: { value: new THREE.Vector3(Math.cos(dir), 0, Math.sin(dir)) },
    uWdTime: { value: 0 },
  };
  material.userData.windSpeed = 0.4 + 1.6 * w.windSpeed;
  material.userData.plantSpeed = plant.stemSpeed;
  material.userData.wholeSpeed = plant.whole.speed;
  material.userData.anim = u;
  // Different code per kind / plant sway / glitch on-off → different compiled program (key).
  const key = `anim-${kind}-${followStem ? 1 : 0}${stemGlitch ? 1 : 0}-${glitch > 0 ? 1 : 0}-${whole ? 1 : 0}-${wind > 0 ? 1 : 0}`;
  patchShader(material, key, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n#define ANIM_KIND ${KIND[kind]}\n${followStem ? "#define ANIM_FOLLOW\n" : ""}${stemGlitch ? "#define ANIM_STEM_GLITCH\n" : ""}${wind > 0 ? "#define ANIM_WIND\n" : ""}${HEADER}`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${WIND_NORMAL}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${MOVE}`)
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>\n${followStem ? FOLLOW : ""}\n${glitch > 0 ? TEAR_PART : ""}\n${whole ? TEAR_WHOLE : ""}`,
      );
  });
}

