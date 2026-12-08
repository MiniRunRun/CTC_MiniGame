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
import { ALONG, PATTERN, PATTERN_TYPE } from "./glsl";
import { isSurfacePattern } from "./patterns";
import { TSL, TSL_HELPERS, tslFunction, tslUniforms } from "./tslTextures";
import { patchShader } from "./shaderPatch";

const MASK_TYPE = { ...PATTERN_TYPE, along: 100, up: 101 } as Record<string, number>;
const BLEND = { cut: 0, mix: 1, add: 2, multiply: 3 } as const;

const VERT_HEAD_T = /* glsl */ `
uniform float uMxSize;
uniform vec3 uMxCenter;
uniform float uMxRadius;
varying vec3 vMxObj;
varying vec3 vMxLoc;
varying vec3 vMxOff;
varying float vMxAlong;
varying float vMxUp;
#ifdef MX_SURFACE
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec3 vMxS;
#endif
`;
const VERT_MAIN_T = /* glsl */ `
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
  #ifdef MX_SURFACE
    #ifdef MX_ROUND
      vMxS = vec3(cos(6.2831853 * aAcross), sin(6.2831853 * aAcross), aAlong);
      vMxObj = vec3(vMxS.x * 0.3, aAlong, vMxS.y * 0.3) + mxOff;
      vMxLoc = vec3(vMxS.x * 0.6, aAlong * 2.0 - 1.0, vMxS.y * 0.6);
    #else
      vMxS = vec3(aAcross, 0.0, aAlong);
      vMxObj = vec3((aAcross - 0.5) * 0.4, aAlong, 0.0) + mxOff;
      vMxLoc = vec3((aAcross - 0.5) * 0.8, aAlong * 2.0 - 1.0, 0.0);
    #endif
  #endif
}
`;
const FRAG_HEAD_T = /* glsl */ `
uniform int uMxType;
uniform float uMxScale, uMxFlow, uMxTime;
varying vec3 vMxObj;
varying vec3 vMxLoc;
varying vec3 vMxOff;
varying float vMxAlong;
varying float vMxUp;
#ifdef MX_SURFACE
varying vec3 vMxS;
#endif
uniform float uMxP[10];
uniform vec3 uMxC[4];
MX_TSL_CODE
`;
const MASK_FRAG_HEAD = /* glsl */ `
uniform int uMxBlend;
uniform float uMxBalance, uMxSoft, uMxInvert;
`;
// Sets the float mxV (declared by the caller) to the texture value 0–1 at this pixel.
const VALUE_T = /* glsl */ `
    if (uMxType == 100) mxV = vMxAlong;
    else if (uMxType == 101) mxV = vMxUp;
    else {
      #ifdef MX_TSL
        vec3 mxO = vMxOff + vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25);
        mxV = txPatternMx(vMxLoc.zxy, mxO.zxy, uMxP, uMxC, uMxTime).a;
      #else
        #ifdef MX_SURFACE
        if (uMxType >= SURFACE_FIRST) {
          #ifdef MX_ROUND
            float mxU = atan(vMxS.y, vMxS.x) / 6.2831853 + 0.5;
          #else
            float mxU = vMxS.x;
          #endif
          mxV = surfPattern(uMxType, vec2(mxU * max(1.0, floor(uMxScale + 0.5)), vMxS.z * uMxScale * 2.0 - uMxTime * uMxFlow * 0.6));
        } else
        #endif
        mxV = patternAt(uMxType, vMxObj * uMxScale + vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25));
      #endif
    }
`;

/**
 * The texture part of a mask, with its own names (prefix "Mx" for the mask, "Ti" for a style's Input 输入,
 * texInput.ts), so one material can carry both. `value` sets `<p>V` (declare it first).
 */
export function textureGlsl(P: string) {
  const p = P.toLowerCase();
  const D = P.toUpperCase() + "_";
  const r = (s: string) => s.replace(/Mx/g, P).replace(/mx/g, p).replace(/MX_/g, D);
  return { vertHead: ALONG + r(VERT_HEAD_T), vertMain: r(VERT_MAIN_T), fragHead: PATTERN + r(FRAG_HEAD_T), value: r(VALUE_T), surface: D + "SURFACE", round: D + "ROUND", tsl: D + "TSL", tslCode: D + "TSL_CODE" };
}

const MX = textureGlsl("Mx");
const FRAG_END = /* glsl */ `
  {
    float mxV;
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
  const t = textureSetup("Mx", { tex: mix.mask, scale: mix.scale, params: mix.maskParams, map: mix.maskMap, flow: mix.flow }, size, bounds, round);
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

/** What a texture is (the mask, or a style's Input 输入): same settings, same look. */
export interface TextureSettings {
  tex: string; // MaskBy: a pattern, "along" or "up"
  scale: number;
  params?: Record<string, number[]>;
  map?: "solid" | "surface";
  flow: number;
}

/**
 * Uniforms and GLSL for a texture with prefix P (textureGlsl). `t.uniforms.u<P>Time` must be advanced every frame
 * for Flow (material.userData.mixTime / texInTime, tickMaterials).
 */
export function textureSetup(P: string, s: TextureSettings, size: number, bounds?: THREE.Sphere, round = false) {
  const g = textureGlsl(P);
  const tsl = TSL[s.tex] ? s.tex : null;
  const { P: tp, C } = tslUniforms(tsl ?? "", s.params, undefined, (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; });
  const uniforms: Record<string, { value: unknown }> = {
    [`u${P}P`]: { value: tp },
    [`u${P}C`]: { value: C.map((c) => new THREE.Vector3(...c)) },
    [`u${P}Center`]: { value: bounds ? bounds.center.clone() : new THREE.Vector3() },
    [`u${P}Radius`]: { value: bounds && bounds.radius > 0 ? bounds.radius : Math.max(size, 0.01) * 0.5 },
    [`u${P}Size`]: { value: Math.max(size, 0.01) },
    [`u${P}Type`]: { value: MASK_TYPE[s.tex] },
    [`u${P}Scale`]: { value: s.scale },
    [`u${P}Flow`]: { value: s.flow },
    [`u${P}Time`]: { value: 0 },
  };
  const masked = s.tex !== "along" && s.tex !== "up";
  const surface = masked && (s.map === "surface" || isSurfacePattern(s.tex as Parameters<typeof isSurfacePattern>[0]));
  const defs = surface ? `#define ${g.surface}\n${round ? `#define ${g.round}\n` : ""}` : "";
  const fragHead = defs + g.fragHead.replace(g.tslCode, tsl ? `#define ${g.tsl}\n${TSL_HELPERS}\n${tslFunction(tsl, `txPattern${P}`)}` : "");
  return {
    uniforms,
    time: uniforms[`u${P}Time`] as { value: number },
    vertHead: defs + g.vertHead,
    vertMain: g.vertMain,
    fragHead,
    value: g.value,
    key: `${tsl ?? ""}-${surface ? (round ? "sr" : "s") : ""}`,
  };
}
