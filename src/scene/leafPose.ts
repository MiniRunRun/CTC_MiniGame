// Leaf pose 叶子姿态 in the vertex shader (plant/leafPose.ts, docs/LEAF_POSE_RESEARCH.md). The leaf mesh stays a
// flat blade (blade.ts: length +X, width Z, front +Y); every copy is bent here, each with its own variation:
//   1. cross-section: margins roll and ripple, the two halves fold up around the midrib (per side → uneven)
//   2. midrib: walked in 12 steps, each turning by the pose's curvature (arch, droop, tip curl, side bend), so the
//      length is kept and the tip can hook right over
//   3. twist about the midrib, growing toward the tip
// The vertex = midrib point + its cross-section turned into the midrib frame there; the normal turns with the same
// frame. Seed = the copy's instance index, so each leaf is varied the same way every frame. A drying leaf (aWither)
// droops, folds and curls its tip down. Runs after the young-leaf fold (unfold.ts) and before wither / animation.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";
import type { LeafPose } from "../plant/leafPose";

export interface LeafPoseUniforms {
  uLpA: { value: THREE.Vector4 }; // arch, droop, tip, side
  uLpB: { value: THREE.Vector4 }; // fold, twist, roll, wave
  uLpC: { value: THREE.Vector4 }; // waves, asym, vary, on
  uLpL: { value: THREE.Vector2 }; // leaf length, widest half-width (fraction of length)
}

const VERT_HEAD = /* glsl */ `
uniform vec4 uLpA;
uniform vec4 uLpB;
uniform vec4 uLpC;
uniform vec2 uLpL;
#if defined(USE_INSTANCING) && !defined(ATTR_WITHER)
#define ATTR_WITHER
attribute float aWither;
#endif
float lpHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
// This copy's pose: the set pose varied by its seed, then drying (w) on top.
void lpVary(float seed, float w, out vec4 A, out vec4 B) {
  float vr = uLpC.z;
  float h1 = lpHash(seed) - 0.5, h2 = lpHash(seed + 1.7) - 0.5, h3 = lpHash(seed + 3.1) - 0.5;
  float h4 = lpHash(seed + 4.9) - 0.5, h5 = lpHash(seed + 6.3) - 0.5, h6 = lpHash(seed + 8.2) - 0.5;
  A = uLpA;
  B = uLpB;
  A.x = A.x * (1.0 + vr * h1 * 1.2) + vr * h1 * 0.3;
  A.y = A.y * (1.0 + vr * h2) + vr * h2 * 0.35;
  A.z = A.z * (1.0 + vr * h3 * 1.2) + vr * h3 * 0.6;
  A.w = A.w * (1.0 + vr * h4) + vr * h4 * 0.5;
  B.x = max(0.0, B.x * (1.0 + vr * h5) + vr * (h5 + 0.5) * 0.2);
  B.y = B.y * (1.0 + vr * h6) + vr * h6 * 0.5;
  A.y += w * 0.8;
  A.z -= w * 0.9;
  B.x += w * 0.5;
  B.z += w * 0.4;
}
// Midrib angles at v (0 base → 1 tip): pitch (up / down), yaw (sideways), twist.
vec3 lpAngles(float v, vec4 A, vec4 B) {
  float r = clamp((v - 0.62) / 0.38, 0.0, 1.0);
  float pitch = A.x * 0.9 * (1.0 - 2.0 * v) - A.y * 1.5 * v * v + A.z * 2.4 * r * r;
  return vec3(pitch, A.w * 1.3 * v, B.y * 2.0 * v);
}
// Frame turning blade space (x along, y front, z across) into the posed midrib frame.
mat3 lpFrame(vec3 ang) {
  float cp = cos(ang.x), sp = sin(ang.x), cy = cos(ang.y), sy = sin(ang.y), ct = cos(ang.z), st = sin(ang.z);
  mat3 rz = mat3(cp, sp, 0.0, -sp, cp, 0.0, 0.0, 0.0, 1.0);
  mat3 ry = mat3(cy, 0.0, sy, 0.0, 1.0, 0.0, -sy, 0.0, cy);
  mat3 rx = mat3(1.0, 0.0, 0.0, 0.0, ct, st, 0.0, -st, ct);
  return ry * rz * rx;
}
// Midrib point at s (0 – L), 12 steps.
vec3 lpMidrib(float s, vec4 A, vec4 B) {
  float L = uLpL.x;
  vec3 p = vec3(0.0);
  float ds = s / 12.0;
  for (int i = 0; i < 12; i++) {
    vec3 ang = lpAngles((float(i) + 0.5) * ds / L, A, B);
    p += ds * vec3(cos(ang.x) * cos(ang.y), sin(ang.x), cos(ang.x) * sin(ang.y));
  }
  return p;
}
float lpFoldAngle(float side, vec4 B) {
  return side * B.x * (1.0 + side * uLpC.y * 0.6) * 1.1;
}
vec3 lpRotX(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x, v.y * c + v.z * s, -v.y * s + v.z * c);
}
float lpSeed() {
#ifdef USE_INSTANCING
  return float(gl_InstanceID) * 1.618 + 0.37;
#else
  return 0.37;
#endif
}
float lpWither() {
#ifdef USE_INSTANCING
  return aWither;
#else
  return 0.0;
#endif
}
`;

// Margin height from roll + wave at rest point p (blade space), and its slope across (d/dz) and along (d/dx).
const CROSS = /* glsl */ `
  float lpL = uLpL.x, lpHalf = max(uLpL.y * lpL, 1e-4);
  float lpSide = sign(position.z);
  float lpU = clamp(abs(position.z) / lpHalf, 0.0, 1.0);
  float lpV = clamp(position.x / lpL, 0.0, 1.0);
  float lpWaveAmp = lpB.w * 0.07 * lpL * (1.0 + lpSide * uLpC.y * 0.5);
  float lpPh = lpV * 3.14159 * 2.0 * uLpC.x + lpSide * 1.57 + lpSeedV * 6.28;
  float lpRollT = smoothstep(0.35, 1.0, lpU);
  float lpRollH = -lpB.z * 0.35 * lpHalf * lpRollT * lpRollT;
  float lpH = lpWaveAmp * lpU * lpU * sin(lpPh) + lpRollH;
  float lpDz = lpSide * (lpWaveAmp * 2.0 * lpU * sin(lpPh) - lpB.z * 0.35 * lpHalf * 2.0 * lpRollT * (6.0 * lpRollT * (1.0 - lpRollT) / 0.65)) / lpHalf;
  float lpDx = lpWaveAmp * lpU * lpU * cos(lpPh) * 3.14159 * 2.0 * uLpC.x / lpL;
`;

const NORMAL_MAIN = /* glsl */ `
if (uLpC.w > 0.5) {
  float lpSeedV = lpSeed();
  vec4 lpA, lpB;
  lpVary(lpSeedV, lpWither(), lpA, lpB);
  ${CROSS}
  vec3 lpN = objectNormal;
  lpN = normalize(lpN - vec3(lpDx, 0.0, lpDz) * lpN.y);
  lpN = lpRotX(lpN, lpFoldAngle(lpSide, lpB));
  objectNormal = lpFrame(lpAngles(lpV, lpA, lpB)) * lpN;
}
`;

const VERT_MAIN = /* glsl */ `
if (uLpC.w > 0.5) {
  float lpSeedV = lpSeed();
  vec4 lpA, lpB;
  lpVary(lpSeedV, lpWither(), lpA, lpB);
  ${CROSS}
  float lpS = clamp(position.x, 0.0, lpL);
  // Cross-section: margins roll / ripple, narrower where rolled, then each half folds up about the midrib.
  vec3 lpC = vec3(transformed.x - lpS, transformed.y + lpH, transformed.z * (1.0 - abs(lpB.z) * 0.2 * lpRollT));
  lpC = lpRotX(lpC, lpFoldAngle(lpSide, lpB));
  transformed = lpMidrib(lpS, lpA, lpB) + lpFrame(lpAngles(lpV, lpA, lpB)) * lpC;
}
`;

const ZERO = (): LeafPoseUniforms => ({
  uLpA: { value: new THREE.Vector4() },
  uLpB: { value: new THREE.Vector4() },
  uLpC: { value: new THREE.Vector4(3, 0, 0, 0) },
  uLpL: { value: new THREE.Vector2(0.1, 0.2) },
});

/** Adds the pose to a leaf material (or its shadow depth material). Pass `shared` to drive several from one set. */
export function applyLeafPose(material: THREE.Material, length: number, half: number, shared?: LeafPoseUniforms): LeafPoseUniforms {
  const u = shared ?? ZERO();
  u.uLpL.value.set(Math.max(length, 1e-4), Math.max(half, 0.02));
  material.userData.leafPose = u;
  patchShader(material, "leafpose", (shader) => {
    Object.assign(shader.uniforms, u);
    let v = VERT_HEAD + shader.vertexShader;
    if (v.includes("#include <beginnormal_vertex>")) v = v.replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${NORMAL_MAIN}`);
    shader.vertexShader = v.replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
  });
  return u;
}

export const canPose = canWither;

/** Sets the pose on a part's materials (and their shadow materials). Flat + no variation switches it off. */
export function setLeafPose(materials: (THREE.Material | null | undefined)[], p: LeafPose) {
  const on = [p.arch, p.droop, p.tip, p.side, p.fold, p.twist, p.roll, p.wave, p.vary].some((x) => Math.abs(x) > 1e-3);
  for (const m of materials) {
    for (const mat of [m, m?.userData.dsDepth as THREE.Material | undefined]) {
      const u = mat?.userData.leafPose as LeafPoseUniforms | undefined;
      if (!u) continue;
      u.uLpA.value.set(p.arch, p.droop, p.tip, p.side);
      u.uLpB.value.set(p.fold, p.twist, p.roll, p.wave);
      u.uLpC.value.set(p.waves, p.asym, p.vary, on ? 1 : 0);
    }
  }
}
