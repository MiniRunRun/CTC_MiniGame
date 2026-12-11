// Texture engine 纹理引擎 (2026-12-10, owner: "merge the texture engines"). ONE way to turn a texture choice into a
// number 0–1 per pixel (and, for the TSL Textures, a color), used by every system that draws with a texture:
//   Pattern 图案      (Natural, surface.ts, prefix "Sp"): mixes a color in, raises bumps, cuts holes, glows, depth
//   Input 输入        (any style, texInput.ts, prefix "Ti"): the style draws with it (color / tone / lines / glow)
//   Mask 遮罩         (Mix, mix.ts, prefix "Mx"): where material B shows
// Before, Pattern had its own copy of the same coordinates and sampling code; now all three call this file, so a
// texture looks exactly the same wherever it is used, and a new feature (Sharp, Bleed…) reaches all of them.
//
// Source → value:
//   along / up          the spot along the part (base → tip) / which way the surface faces
//   a 3D pattern        patternAt (glsl.ts) in the part's own space, in part lengths × scale (solid, no seams)
//   a Surface pattern   surfPattern in the part's (across, along) coordinates (follows each blade, wraps round)
//   a TSL Texture       txPattern<P> (tslTextures.ts), centred on the part's bounding sphere; also a full color
// Map 贴法 "surface" draws 3D / TSL patterns on a sheet / tube made from (across, along) instead of the 3D position.
// Shared settings: scale, flow (drifts over time), sharp (soft → hard two-tone edge), bleed (ikat: smeared threads).
//
// Several textures can sit on one material (e.g. a Pattern and an Input): each gets its own prefix, so all names
// differ; the shared GLSL libraries are include-guarded.
import * as THREE from "three";
import { ALONG, PATTERN, PATTERN_TYPE } from "./glsl";
import { isSurfacePattern } from "./patterns";
import { TSL, TSL_HELPERS, tslFunction, tslUniforms } from "./tslTextures";

/** What a texture is: the same settings for a Pattern, an Input and a Mask. */
export interface TextureSettings {
  tex: string; // a pattern (PatternType), "along" or "up"
  scale: number;
  params?: Record<string, number[]>; // TSL Texture sliders, per texture
  colors?: Record<string, string[]>; // TSL Texture colors, per texture (Pattern only; the others use .a)
  map?: "solid" | "surface";
  flow: number;
  sharp?: number; // 0 – 1
  bleed?: number; // 0 – 1
  /** Density 密度 (Simple Styling, 2026-12-10): how much of the part the pattern covers, 0 – 1; missing = as drawn. */
  density?: number;
}

const TEX_ID = { ...PATTERN_TYPE, along: 100, up: 101 } as Record<string, number>;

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
// After <begin_vertex>: the rest position (before any animation moves `transformed`), so textures stick to the part.
const VERT_MAIN_T = /* glsl */ `
{
  vec3 mxOff = vec3(0.0);
  #ifdef USE_INSTANCING
    mxOff = instanceMatrix[3].xyz * 7.31; // each copy gets its own stretch of the texture
  #endif
  vMxObj = position / uMxSize + mxOff;
  vMxLoc = (position - uMxCenter) / uMxRadius;
  vMxOff = mxOff;
  vMxAlong = aAlong;
  vMxUp = normalize(objectNormal).y * 0.5 + 0.5;
  #ifdef MX_SURFACE
    // Surface map: (across, along) instead of the 3D position; 3D textures get a matching point on a sheet / tube.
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
uniform float uMxScale, uMxFlow, uMxTime, uMxSharp, uMxBleed, uMxDensity;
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
// Bleed (ikat): each thread across the part is shifted along it by its own amount, plus a ragged wobble.
float mxBleed(vec2 q) {
  return uMxBleed * ((hash21(vec2(floor(q.x * 10.0), 3.7)) - 0.5) * 0.5 + (noise3(vec3(q.x * 12.0, q.y * 1.5, 0.0)) - 0.5) * 0.6);
}
// A 3D pattern at a point already in pattern units (part lengths × scale): Flow drifts it, Bleed smears it.
float mxSolid(vec3 p) {
  p += vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25);
  if (uMxBleed > 0.0) p.y += mxBleed(p.xz + p.zx * 0.7);
  return patternAt(uMxType, p);
}
#ifdef MX_SURFACE
// A Surface pattern at this pixel: (across, along) → repeats (a whole number around), Flow, Bleed.
float mxSurf() {
  #ifdef MX_ROUND
    float u = atan(vMxS.y, vMxS.x) / 6.2831853 + 0.5;
  #else
    float u = vMxS.x;
  #endif
  vec2 q = vec2(u * max(1.0, floor(uMxScale + 0.5)), vMxS.z * uMxScale * 2.0);
  q.y -= uMxTime * uMxFlow * 0.6;
  if (uMxBleed > 0.0) q.y += mxBleed(q);
  return surfPattern(uMxType, q);
}
#endif
#ifdef MX_TSL
// A TSL Texture at a centred part-space point (axes turned so its "up" runs along the part) + this copy's offset.
vec4 mxTsl(vec3 loc, vec3 off) {
  vec3 o = off + vec3(0.0, uMxTime * uMxFlow * 0.6, uMxTime * uMxFlow * 0.25);
  return txPatternMx(loc.zxy, o.zxy, uMxP, uMxC, uMxTime);
}
#endif
`;
// Sets the caller's `float mxV` (0–1) and `vec4 mxRgb` (a TSL Texture's color; r < −50 = none) at this pixel.
const VALUE_T = /* glsl */ `
    mxRgb = vec4(-100.0);
    if (uMxType == 100) mxV = vMxAlong;
    else if (uMxType == 101) mxV = vMxUp;
    else {
      #ifdef MX_TSL
        mxRgb = mxTsl(vMxLoc, vMxOff);
        mxV = mxRgb.a;
      #else
        #ifdef MX_SURFACE
        if (uMxType >= SURFACE_FIRST) mxV = mxSurf(); else
        #endif
        mxV = mxSolid(vMxObj * uMxScale);
      #endif
      if (uMxDensity >= 0.0) { // Density: the share of the part the pattern covers (its threshold moves)
        float mxC = 1.0 - uMxDensity, mxW = 0.22 * (1.0 - uMxSharp) + 0.02;
        mxV = smoothstep(mxC - mxW, mxC + mxW, mxV);
      } else if (uMxSharp > 0.0) { // Sharp: soft → hard two-tone edge
        float mxW = 0.5 * (1.0 - uMxSharp) + 0.015;
        mxV = smoothstep(0.5 - mxW, 0.5 + mxW, mxV);
      }
    }
`;

/** The GLSL of a texture with prefix P (e.g. "Mx" → uMxScale, vMxObj, mxSolid, MX_SURFACE). */
export function textureGlsl(P: string) {
  const p = P.toLowerCase();
  const D = P.toUpperCase() + "_";
  const r = (s: string) => s.replace(/Mx/g, P).replace(/mx/g, p).replace(/MX_/g, D);
  return { vertHead: ALONG + r(VERT_HEAD_T), vertMain: r(VERT_MAIN_T), fragHead: PATTERN + r(FRAG_HEAD_T), value: r(VALUE_T), surface: D + "SURFACE", round: D + "ROUND", tsl: D + "TSL", tslCode: D + "TSL_CODE" };
}

export interface TextureSetup {
  uniforms: Record<string, { value: unknown }>;
  /** u<P>Time: advance it every frame for Flow (tickMaterials). */
  time: { value: number };
  vertHead: string;
  vertMain: string;
  fragHead: string;
  /** Sets `float <p>V` and `vec4 <p>Rgb` (declare both first). */
  value: string;
  /** For the shader cache key: which variant of the code this is. */
  key: string;
  surface: boolean;
  tsl: string | null;
}

/**
 * Uniforms and GLSL for a texture with prefix P. `size` = the part's length (pattern units), `bounds` = its
 * part-space bounding sphere (TSL Textures are centred on it), `round` = a round part (stem, ball): Surface patterns
 * wrap round it by angle. Paste vertHead after <common> and vertMain after <begin_vertex> in the vertex shader;
 * fragHead in the fragment header, then `float <p>V; vec4 <p>Rgb;` + value where the value is needed.
 */
export function textureSetup(P: string, s: TextureSettings, size: number, bounds?: THREE.Sphere, round = false): TextureSetup {
  const g = textureGlsl(P);
  const tsl = TSL[s.tex] ? s.tex : null;
  const { P: tp, C } = tslUniforms(tsl ?? "", s.params, s.colors, (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; });
  const uniforms: Record<string, { value: unknown }> = {
    [`u${P}P`]: { value: tp },
    [`u${P}C`]: { value: C.map((c) => new THREE.Vector3(...c)) },
    [`u${P}Center`]: { value: bounds ? bounds.center.clone() : new THREE.Vector3() },
    [`u${P}Radius`]: { value: bounds && bounds.radius > 0 ? bounds.radius : Math.max(size, 0.01) * 0.5 },
    [`u${P}Size`]: { value: Math.max(size, 0.01) },
    [`u${P}Type`]: { value: TEX_ID[s.tex] },
    [`u${P}Scale`]: { value: s.scale },
    [`u${P}Flow`]: { value: s.flow },
    [`u${P}Time`]: { value: 0 },
    [`u${P}Sharp`]: { value: s.sharp ?? 0 },
    [`u${P}Bleed`]: { value: s.bleed ?? 0 },
    [`u${P}Density`]: { value: s.density ?? -1 },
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
    surface,
    tsl,
  };
}
