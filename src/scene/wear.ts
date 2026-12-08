// Wear 自然痕迹: "stage 2" of the owner's VibeCoding video, for the default Natural look (no Pattern, no Image).
// Instead of one flat color and one fixed roughness for the whole part, procedural marks of a real plant's life,
// and every mark changes color, roughness and surface relief TOGETHER (one value drives all three):
//   cells     fine cell grain everywhere: tiny relief, roughness wobbles (no two spots shine the same)
//   blemish   sparse spots (insect bites, sun scorch, bruises): browner, matte, slightly sunken
//   dry       blades only: tips and edges dry out — tan, matte, crinkled
//   dew       a few wet patches: darker, much glossier, smooth
//   fibers    round parts (stems, buds): streaks along the part — relief and slight color, like plant fibres
// All in the part's rest space (position / part length, plus a per-copy offset), so marks stick to the part and
// differ between copies of the same leaf. No vertices are added: it is all per pixel.
// Metalness stays 0: plants have no bare metal.
import * as THREE from "three";
import { ALONG, NOISE, HASH } from "./glsl";
import { patchShader, patternTime } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
uniform float uWrSize;
varying vec3 vWrP;
varying vec2 vWrS; // (across, along)
`;

// After <begin_vertex>: rest position, before animation moves `transformed`.
const VERT_MAIN = /* glsl */ `
{
  vec3 wrOff = vec3(0.0);
  #ifdef USE_INSTANCING
    wrOff = instanceMatrix[3].xyz * 5.17; // each copy its own marks
  #endif
  vWrP = position / uWrSize + wrOff;
  vWrS = vec2(aAcross, aAlong);
}
`;

const FRAG_HEAD = /* glsl */ `
${HASH}
${NOISE}
uniform float uWrAmt, uWrBlade, uWrSize, uWrTime;
varying vec3 vWrP;
varying vec2 vWrS;
float wrFbm(vec3 p) { return (noise3(p) * 0.55 + noise3(p * 2.1 + 3.1) * 0.3 + noise3(p * 4.3 + 7.7) * 0.15); }
`;

// After <metalnessmap_fragment>: the base color, part color, leaf/petal looks and their roughness are all done.
const FRAG_SURF = /* glsl */ `
float wrH = 0.0; // relief, in "part units" (turned into meters for the bump below)
{
  vec3 p = vWrP;
  float a = uWrAmt;
  // Cells: fine grain everywhere.
  float cells = noise3(p * 70.0) * 0.6 + noise3(p * 23.0) * 0.4;
  wrH += (cells - 0.5) * 0.25;
  float rough = (noise3(p * 9.0 + 2.0) - 0.5) * 0.35 + (cells - 0.5) * 0.12;

  // Blemishes: sparse spots, with a darker rim.
  float bn = wrFbm(p * 5.0 + 19.0);
  float blem = smoothstep(0.67, 0.72, bn);
  float rim = smoothstep(0.63, 0.67, bn) - blem;
  vec3 scorch = diffuseColor.rgb * vec3(0.62, 0.5, 0.32) + vec3(0.05, 0.035, 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, scorch, (blem * 0.75 + rim * 0.5) * a);
  rough += blem * 0.3;
  wrH -= blem * 0.6 - rim * 0.3;

  float dew = 0.0;
  // Motion (Animation → Pattern): wet patches creep down the part and their gloss glints.
  vec3 wrDrip = vec3(0.0, uWrTime * 0.6, 0.0);
  if (uWrBlade > 0.5) {
    // Dry tips and edges, with a ragged front.
    float edge = 1.0 - min(vWrS.x, 1.0 - vWrS.x) * 2.0; // 0 middle → 1 edge
    float front = vWrS.y * 0.85 + edge * 0.35 + (wrFbm(p * 7.0) - 0.5) * 0.35;
    float dry = smoothstep(0.86, 0.98, front);
    vec3 tanC = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.35, 1.05, 0.6) + vec3(0.06, 0.04, 0.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, tanC, dry * a);
    rough += dry * 0.35;
    wrH += dry * (noise3(p * 40.0) - 0.5) * 1.2; // crinkled
    // Dew: a few wet patches on the face.
    dew = smoothstep(0.7, 0.78, wrFbm(p * 3.0 + 41.0 + wrDrip)) * (1.0 - dry);
  } else {
    // Fibres along round parts.
    float fib = noise3(vec3(p.x * 45.0, p.y * 3.0, p.z * 45.0));
    wrH += (fib - 0.5) * 0.35;
    diffuseColor.rgb *= 1.0 + (fib - 0.5) * 0.18 * a;
    dew = smoothstep(0.74, 0.8, wrFbm(p * 3.0 + 41.0 + wrDrip));
  }
  diffuseColor.rgb *= 1.0 - dew * 0.12 * a;
  rough -= dew * (0.55 + 0.4 * sin(uWrTime * 3.0 + p.x * 9.0 + p.z * 7.0) * step(0.001, uWrTime));
  wrH *= 1.0 - dew * 0.8; // water fills the grain

  roughnessFactor = clamp(roughnessFactor + rough * a, 0.05, 1.0);
  wrH *= a;
}
`;

const FRAG_BUMP = /* glsl */ `
{
  float h = wrH * uWrSize * 0.004;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1) * faceDirection;
  vec3 grad = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  normal = normalize(abs(det) * normal - grad);
}
`;

/** Adds Wear to a MeshStandard / MeshPhysical material. `amount` 0 – 1 (0 = nothing added). */
export function applyWear(material: THREE.Material, amount: number, size: number, blade: boolean) {
  if (amount <= 0) return;
  const uniforms = {
    uWrAmt: { value: amount },
    uWrBlade: { value: blade ? 1 : 0 },
    uWrSize: { value: Math.max(size, 0.01) },
    uWrTime: patternTime(material),
  };
  patchShader(material, "wear", (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>\n${FRAG_SURF}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${FRAG_BUMP}`);
  });
}
