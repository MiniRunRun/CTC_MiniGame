// Natural motion 自然材质动态 (Animation → Pattern 图案流动), as the owner picked, all at once:
//   breathe  呼吸光泽  the whole surface's gloss slowly rises and falls, like the petal breathing
//   flow     颜色流动  the part's color gradient flows from base to tip (a ramp Color is read further along each
//                      moment, mirrored so it never jumps; the part's own Form colors get a soft light wave instead)
//   sweep    光扫过    a bright band scans from base to tip, then starts again
//   ripple   表面起伏  the surface rises and falls in waves like water or cloth in wind (the normal and a tiny
//                      push of the vertices), so light and shade move with it
// All of it reads the pattern clock (shaderPatch.ts patternTime): 0 = the still picture, exactly as before.
import type * as THREE from "three";
import { ALONG, NOISE, HASH } from "./glsl";
import { ripplePush } from "../plant/joints";
import { patchShader, patternTime } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
${ALONG}
uniform float uNmTime, uNmSize, uNmPush, uNmFull;
varying float vNmAlong;
varying vec3 vNmP;
`;

// After <begin_vertex>: a small push along the normal, travelling from base to tip.
const VERT_RIPPLE = /* glsl */ `
vNmAlong = aAlong;
vNmP = position / uNmSize;
if (uNmTime > 0.0) {
  float nmW = sin(aAlong * 18.0 - uNmTime * 2.2 + position.x / uNmSize * 4.0);
  transformed += objectNormal * nmW * uNmPush * uNmFull;
}
`;

// End of the vertex shader: a ramp Color flows from base to tip (only when the part uses a ramp).
const VERT_FLOW = /* glsl */ `
#if defined(USE_COLOR) && defined(GLSL_PART_COLOR) && !defined(PC_PIECE_PIXEL)
  if (uNmTime > 0.0) {
    float nmFacing = abs(dot(normalize(transformedNormal), normalize(-mvPosition.xyz)));
    float nmRaw = partRaw(aAlong, aPiece, normalize(objectNormal), position, nmFacing) - uNmTime * 0.12;
    float nmTri = 1.0 - abs(fract(nmRaw * 0.5) * 2.0 - 1.0); // mirrored: equals raw at time 0, never jumps
    vColor.rgb = partColor(nmTri);
  }
#endif
}
`;

const FRAG_HEAD = /* glsl */ `
#define NM_FLOW
uniform float uNmTime, uNmSize, uNmRamp, uNmFull;
varying float vNmAlong;
varying vec3 vNmP;
${HASH}
${NOISE}
`;

// After <color_fragment>: Form colors (no ramp) get a soft light wave flowing base → tip instead.
const FRAG_FLOW = /* glsl */ `
if (uNmTime > 0.0 && uNmRamp < 0.5) {
  float nmF = sin((vNmAlong * 1.2 - uNmTime * 0.18) * 6.2831853);
  diffuseColor.rgb *= 1.0 + 0.14 * nmF;
}
`;

// After <roughnessmap_fragment>: breathing gloss.
const FRAG_BREATHE = /* glsl */ `
if (uNmTime > 0.0) {
  float nmB = 0.5 - 0.5 * cos(uNmTime * 1.1); // 0 → 1 → 0, about 6 s a breath at speed 1
  roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.35, nmB);
}
`;

// After <normal_fragment_maps>: ripple bump, same waves as the vertex push plus a slower cross wave.
const FRAG_RIPPLE = /* glsl */ `
if (uNmTime > 0.0) {
  float nmH = sin(vNmAlong * 18.0 - uNmTime * 2.2 + vNmP.x * 4.0) + 0.5 * sin(vNmP.z * 9.0 + vNmP.y * 3.0 - uNmTime * 1.3);
  nmH *= uNmSize * 0.004 * uNmFull;
  vec3 nmSx = dFdx(-vViewPosition), nmSy = dFdy(-vViewPosition);
  vec3 nmR1 = cross(nmSy, normal), nmR2 = cross(normal, nmSx);
  float nmDet = dot(nmSx, nmR1) * faceDirection;
  vec3 nmGrad = sign(nmDet) * (dFdx(nmH) * nmR1 + dFdy(nmH) * nmR2);
  vec3 nmDetN = abs(nmDet) * normal - nmGrad; // edge-on or tiny triangles make it zero long: keep the normal then (NaN = black flashes)
  if (dot(nmDetN, nmDetN) > 1e-30) normal = normalize(nmDetN);
}
`;

// After <emissivemap_fragment>: a bright band scanning base → tip, with a soft ragged front.
const FRAG_SWEEP = /* glsl */ `
if (uNmTime > 0.0) {
  float nmPos = fract(uNmTime * 0.12) * 1.5 - 0.25;
  float nmD = (vNmAlong + (noise3(vNmP * 3.0) - 0.5) * 0.08 - nmPos) / 0.07;
  float nmBand = exp(-nmD * nmD);
  totalEmissiveRadiance += (diffuseColor.rgb * 0.6 + 0.25) * nmBand * 0.55 * uNmFull;
}
`;

/** Adds the Natural motion to a Natural material. `ramp` = the part's Color is a ramp (applyPartColor ran). `thin` = the
 *  part's thinnest radius, for tubes (stem): the push stays well inside it (plant/joints.ts ripplePush). */
export function applyNaturalMotion(material: THREE.Material, size: number, ramp: boolean, thin = Infinity) {
  const u = {
    uNmTime: patternTime(material),
    uNmSize: { value: Math.max(size, 0.01) },
    uNmPush: { value: ripplePush(size, thin) },
    uNmRamp: { value: ramp ? 1 : 0 },
    uNmFull: (material.userData.naturalFull ??= { value: 1 }) as { value: number }, // less for the slight motion (alive.ts)
  };
  patchShader(material, "natural-motion", (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_RIPPLE}`)
      .replace(/}\s*$/, VERT_FLOW);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAG_FLOW}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${FRAG_BREATHE}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${FRAG_RIPPLE}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${FRAG_SWEEP}`);
  });
}
