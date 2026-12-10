// Mix 融合 (MixSpec, made in the Lab 实验室): a part is drawn twice — material A as usual, then material B on the
// same surface, kept only where a mask says so. Any two styles can be mixed (Pearl + Glitch, Ink + Dream…).
// The mask is computed the same way for every material type, so it lines up exactly:
//   value  = a 3D pattern in the part's own space (glsl.ts patternAt: noise / cells / spots / scales / cracks /
//            marble / wood), or along the part (base → tip), or up (which way the surface faces)
//   mask   = smoothstep around 1 − balance, width = softness; invert flips it; flow drifts the pattern over time
//   blend  cut 切分 → B is opaque where mask > ½ (discard elsewhere), a crisp border, no sorting problems
//          mix 渐变 → B's alpha = mask (see-through, soft)      add 叠光 → B's color × mask is added as light
//          multiply 正片叠底 → A × B where the mask is (B tints / darkens A)
// Mask Map 贴法 "surface" (and the Surface patterns): the mask is drawn in (aAcross, aAlong) like surface.ts, so it
// follows each blade and wraps round stems (MX_SURFACE, MX_ROUND).
// B is drawn after A (renderOrder) with depth test ≤ and a small polygon offset so it wins on the same surface.
// Hook: B's vertex shader passes the part-space position / along / up; the mask code goes at the very end of B's
// fragment shader (after its lighting, look and color-space code).
import * as THREE from "three";
import type { MixSpec } from "../plant/spec";
import { patchShader } from "./shaderPatch";
import { textureGlsl, textureSetup } from "./texture";

const BLEND = { cut: 0, mix: 1, add: 2, multiply: 3 } as const;

const MASK_FRAG_HEAD = /* glsl */ `
uniform int uMxBlend;
uniform float uMxBalance, uMxSoft, uMxInvert;
`;
const MX = textureGlsl("Mx");
const FRAG_END = /* glsl */ `
  {
    float mxV;
    vec4 mxRgb;
${MX.value}
    float mxEdge = 1.0 - uMxBalance;
    float mxS = max(uMxSoft * 0.5, 0.002);
    float mxM = smoothstep(mxEdge - mxS, mxEdge + mxS, mxV);
    if (uMxInvert > 0.5) mxM = 1.0 - mxM;
    if (uMxBlend == 0) { if (mxM < 0.5) discard; }
    else if (uMxBlend == 1) { gl_FragColor.a *= mxM; if (gl_FragColor.a < 0.003) discard; }
    else if (uMxBlend == 2) { gl_FragColor.rgb *= mxM * gl_FragColor.a; }
    else { gl_FragColor.rgb = mix(vec3(1.0), gl_FragColor.rgb, mxM * gl_FragColor.a); gl_FragColor.a = 1.0; }
  }
}
`;

/**
 * Turns material B into the masked top layer of a Mix. `size` = the part's length (pattern scale); `round` = the
 * part is round (stem, ball): surface masks wrap around it by angle.
 */
export function applyMask(material: THREE.Material, mix: MixSpec, size: number, bounds?: THREE.Sphere, round = false) {
  const t = textureSetup("Mx", { tex: mix.mask, scale: mix.scale, params: mix.maskParams, map: mix.maskMap, flow: mix.flow, sharp: mix.maskSharp, bleed: mix.maskBleed }, size, bounds, round);
  const u = {
    ...t.uniforms,
    uMxBlend: { value: BLEND[mix.blend] },
    uMxBalance: { value: mix.balance },
    uMxSoft: { value: mix.blend === "cut" ? 0 : mix.softness },
    uMxInvert: { value: mix.invert ? 1 : 0 },
  };
  material.userData.mixTime = t.time; // Plant.tsx / the Lab advance it every frame (flow)
  material.depthFunc = THREE.LessEqualDepth;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -1;
  if (mix.blend !== "cut") {
    material.transparent = true;
    material.depthWrite = false;
  }
  if (mix.blend === "add") material.blending = THREE.AdditiveBlending;
  if (mix.blend === "multiply") {
    material.blending = THREE.MultiplyBlending;
    material.premultipliedAlpha = true; // three only supports Multiply with premultiplied alpha
  }
  const head = t.fragHead + MASK_FRAG_HEAD;
  patchShader(material, `mix-${t.key}`, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${t.vertHead}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${t.vertMain}`);
    // Our own ShaderMaterials (dream, glitch) have no <common> in the fragment shader: put the header first.
    const f = shader.fragmentShader;
    shader.fragmentShader = (f.includes("#include <common>") ? f.replace("#include <common>", `#include <common>\n${head}`) : head + f)
      .replace(/}\s*$/, FRAG_END);
  });
}
