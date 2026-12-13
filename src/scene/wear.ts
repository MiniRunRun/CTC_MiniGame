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
import { ALONG, NOISE, NOISE_D, HASH, RELIEF } from "./glsl";
import { patchShader } from "./shaderPatch";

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
${NOISE_D}
${RELIEF}
uniform float uWrAmt, uWrBlade, uWrSize, uWrDry;
varying vec3 vWrP;
varying vec2 vWrS;
float wrFbm(vec3 p) { return (noise3(p) * 0.55 + noise3(p * 2.1 + 3.1) * 0.3 + noise3(p * 4.3 + 7.7) * 0.15); }
`;

// After <metalnessmap_fragment>: the base color, part color, leaf/petal looks and their roughness are all done.
const FRAG_SURF = /* glsl */ `
vec3 wrG = vec3(0.0); // slope of the relief over the rest position (the bump below)
{
  vec3 p = vWrP;
  float a = uWrAmt;
  // Cells: fine grain everywhere.
  vec3 pw = fwidth(p);
  float px = max(pw.x, max(pw.y, pw.z)); // size of a pixel on the part
  float k70 = aaKeep(px * 70.0), k23 = aaKeep(px * 23.0);
  vec4 c70 = vec4(0.5, 0.0, 0.0, 0.0), c23 = c70;
  if (k70 > 0.0) c70 = noise3d(p * 70.0);
  if (k23 > 0.0) c23 = noise3d(p * 23.0);
  float cells = 0.5 + (c70.x - 0.5) * 0.6 * k70 + (c23.x - 0.5) * 0.4 * k23;
  wrG += (c70.yzw * 70.0 * 0.6 * k70 + c23.yzw * 23.0 * 0.4 * k23) * (uWrBlade > 0.5 ? 0.12 : 0.2);
  float rough = (noise3(p * 9.0 + 2.0) - 0.5) * 0.35 + (cells - 0.5) * 0.12;

  // Blemishes: sparse spots, with a darker rim.
  float bn = wrFbm(p * 5.0 + 19.0);
  float blem = smoothstep(0.65, 0.75, bn);
  float rim = smoothstep(0.6, 0.68, bn) - blem;
  vec3 scorch = diffuseColor.rgb * vec3(0.62, 0.5, 0.32) + vec3(0.05, 0.035, 0.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, scorch, (blem * 0.75 + rim * 0.5) * a);
  rough += blem * 0.3;

  float dew = 0.0;
  if (uWrBlade > 0.5) {
    // Dry tips and edges, with a ragged front.
    float edge = 1.0 - min(vWrS.x, 1.0 - vWrS.x) * 2.0; // 0 middle → 1 edge
    float front = vWrS.y * 0.85 + edge * 0.35 + (wrFbm(p * 7.0) - 0.5) * 0.35;
    float dry = smoothstep(uWrDry, uWrDry + 0.12, front);
    vec3 tanC = vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.35, 1.05, 0.6) + vec3(0.06, 0.04, 0.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, tanC, dry * a);
    rough += dry * 0.35;
    if (dry > 0.0 && px * 26.0 < 0.45) wrG += dry * noise3d(p * 26.0).yzw * 26.0 * 0.35 * aaKeep(px * 26.0); // crinkled
    // Dew: a few wet patches on the face.
    dew = smoothstep(0.7, 0.78, wrFbm(p * 3.0 + 41.0)) * (1.0 - dry);
  } else {
    // Fibres along round parts.
    vec4 fd = noise3d(vec3(p.x * 45.0, p.y * 3.0, p.z * 45.0));
    float kf = aaKeep(px * 45.0), fib = 0.5 + (fd.x - 0.5) * kf;
    wrG += fd.yzw * vec3(45.0, 3.0, 45.0) * 0.28 * kf;
    diffuseColor.rgb *= 1.0 + (fib - 0.5) * 0.18 * a;
    dew = smoothstep(0.74, 0.8, wrFbm(p * 3.0 + 41.0));
  }
  diffuseColor.rgb *= 1.0 - dew * 0.12 * a;
  rough -= dew * 0.55;
  wrG *= 1.0 - dew * 0.8; // water fills the grain

  roughnessFactor = clamp(roughnessFactor + rough * a, 0.05, 1.0);
  wrG *= a;
}
`;

const FRAG_BUMP = /* glsl */ `
normal = reliefNormal(normal, vViewPosition, vec2(dot(wrG, dFdx(vWrP)), dot(wrG, dFdy(vWrP))) * 0.004 * reliefSize(vWrP, vViewPosition), faceDirection);
`;

/** Adds Wear to a MeshStandard / MeshPhysical material. `amount` 0 – 1 (0 = nothing added). */
export function applyWear(material: THREE.Material, amount: number, size: number, blade: boolean, petal = false) {
  if (amount <= 0) return;
  const uniforms = {
    uWrAmt: { value: amount },
    uWrBlade: { value: blade ? 1 : 0 },
    uWrDry: { value: petal ? 1.06 : 0.94 }, // where drying starts (base → tip + rim): petals only at the very tip
    uWrSize: { value: Math.max(size, 0.01) },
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
