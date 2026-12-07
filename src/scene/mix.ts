// Mix 融合 (MixSpec, made in the Lab 实验室): a part is drawn twice — material A as usual, then material B on the
// same surface, kept only where a mask says so. Any two styles can be mixed (Pearl + Glitch, Ink + Dream…).
// The mask is computed the same way for every material type, so it lines up exactly:
//   value  = a 3D pattern in the part's own space (glsl.ts patternAt: noise / cells / spots / scales / cracks /
//            marble / wood), or along the part (base → tip), or up (which way the surface faces)
//   mask   = smoothstep around 1 − balance, width = softness; invert flips it; flow drifts the pattern over time
//   blend  cut 切分 → B is opaque where mask > ½ (discard elsewhere), a crisp border, no sorting problems
//          mix 渐变 → B's alpha = mask (see-through, soft)      add 叠光 → B's color × mask is added as light
//          multiply 正片叠底 → A × B where the mask is (B tints / darkens A)
// B is drawn after A (renderOrder) with depth test ≤ and a small polygon offset so it wins on the same surface.
// Hook: B's vertex shader passes the part-space position / along / up; the mask code goes at the very end of B's
// fragment shader (after its lighting, look and color-space code).
import * as THREE from "three";
import type { MixSpec } from "../plant/spec";
import { ALONG, PATTERN, PATTERN_TYPE } from "./glsl";
import { TSL, TSL_HELPERS, tslFunction, tslUniforms } from "./tslTextures";
import { patchShader } from "./shaderPatch";

const MASK_TYPE = { ...PATTERN_TYPE, along: 100, up: 101 } as Record<string, number>;
const BLEND = { cut: 0, mix: 1, add: 2, multiply: 3 } as const;

const VERT_HEAD = /* glsl */ `
${ALONG}
uniform float uMxSize;
uniform vec3 uMxCenter;
uniform float uMxRadius;
varying vec3 vMxObj;
varying vec3 vMxLoc;
varying vec3 vMxOff;
varying float vMxAlong;
varying float vMxUp;
`;
const VERT_MAIN = /* glsl */ `
{
  vec3 mxOff = vec3(0.0);
  #ifdef USE_INSTANCING
    mxOff = instanceMatrix[3].xyz * 7.31; // each copy gets its own stretch of the mask
  #endif
  vMxObj = position / uMxSize + mxOff;
  vMxLoc = (position - uMxCenter) / uMxRadius;
  vMxOff = mxOff;
  vMxAlong = aAlong;
  vMxUp = normalize(objectNormal).y * 0.5 + 0.5;
}
`;
const FRAG_HEAD = /* glsl */ `
${PATTERN}
uniform int uMxType, uMxBlend;
uniform float uMxScale, uMxBalance, uMxSoft, uMxInvert, uMxFlow, uMxTime;
varying vec3 vMxObj;
varying vec3 vMxLoc;
varying vec3 vMxOff;
varying float vMxAlong;
varying float vMxUp;
uniform float uMxP[10];
uniform vec3 uMxC[4];
MX_TSL_CODE
`;
const FRAG_END = /* glsl */ `
  {
    float mxV;
    if (uMxType == 100) mxV = vMxAlong;
    else if (uMxType == 101) mxV = vMxUp;
    else {
      #ifdef MX_TSL
        vec3 mxO = vMxOff + vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25);
        mxV = txPatternMx(vMxLoc.zxy, mxO.zxy, uMxP, uMxC, uMxTime).a;
      #else
        mxV = patternAt(uMxType, vMxObj * uMxScale + vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25));
      #endif
    }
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

/** Turns material B into the masked top layer of a Mix. `size` = the part's length (pattern scale). */
export function applyMask(material: THREE.Material, mix: MixSpec, size: number, bounds?: THREE.Sphere) {
  const tsl = TSL[mix.mask] ? mix.mask : null;
  const { P, C } = tslUniforms(tsl ?? "", mix.maskParams, undefined, (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; });
  const u = {
    uMxP: { value: P },
    uMxC: { value: C.map((c) => new THREE.Vector3(...c)) },
    uMxCenter: { value: bounds ? bounds.center.clone() : new THREE.Vector3() },
    uMxRadius: { value: bounds && bounds.radius > 0 ? bounds.radius : Math.max(size, 0.01) * 0.5 },
    uMxSize: { value: Math.max(size, 0.01) },
    uMxType: { value: MASK_TYPE[mix.mask] },
    uMxBlend: { value: BLEND[mix.blend] },
    uMxScale: { value: mix.scale },
    uMxBalance: { value: mix.balance },
    uMxSoft: { value: mix.blend === "cut" ? 0 : mix.softness },
    uMxInvert: { value: mix.invert ? 1 : 0 },
    uMxFlow: { value: mix.flow },
    uMxTime: { value: 0 },
  };
  material.userData.mixTime = u.uMxTime; // Plant.tsx / the Lab advance it every frame (flow)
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
  const head = FRAG_HEAD.replace("MX_TSL_CODE", tsl ? `#define MX_TSL\n${TSL_HELPERS}\n${tslFunction(tsl, "txPatternMx")}` : "");
  patchShader(material, `mix-${tsl ?? ""}`, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    // Our own ShaderMaterials (dream, glitch) have no <common> in the fragment shader: put the header first.
    const f = shader.fragmentShader;
    shader.fragmentShader = (f.includes("#include <common>") ? f.replace("#include <common>", `#include <common>\n${head}`) : head + f)
      .replace(/}\s*$/, FRAG_END);
  });
}
