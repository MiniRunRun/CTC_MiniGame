// Surface layer (表面): extra texture work done per pixel, injected into three's own materials (onBeforeCompile via
// patchShader). Each feature is switched on with a #define, so parts that don't use it pay nothing.
//   image        Color → Image 图片: a small picture shown as crisp pixels (NearestFilter). "wrap" reads it with the
//                part's (aAcross, aAlong) coordinates; "project" = triplanar: the picture is projected from the three
//                axes in the part's own space and blended by the surface direction, so it needs no coordinates
//                (good for fused / piece shapes). Natural and tinted Pearl.
//   pattern      Natural → Pattern 图案: noise (fBm clouds) / cells (Voronoi edges) / spots / scales / cracks /
//                marble / wood (formulas in the spirit of tsl-textures, rewritten for WebGL), computed in 3D in the
//                part's own space (a solid "volume" texture: no seams). Mixes in a color, can raise bumps
//                (normal tilted by the pattern's screen-space slope) and cut holes (discard).
//   depth        Pattern → Depth 体积深度: also samples the pattern 6 steps INTO the part along the view ray and
//                lets it glow through — a cheap raymarch that reads as jelly / glass with something inside.
//   fade / glow / flow  the pattern also makes the part see-through (worn), gives off light, or drifts over time
//                (uSfTime, advanced by Plant.tsx).
//   surface map  Pattern → Map 贴法 "surface" 沿表面 (and the Surface patterns: stripes, bands, dots, triangles, ikat
//                zigzag, checker): the pattern is drawn in the part's (aAcross, aAlong) coordinates instead of 3D, so
//                it follows each blade from base to tip and wraps round stems and balls. Round parts (SF_ROUND) pass
//                across as (cos, sin) of its angle, so the wrap has no seam. Sharp 锐利 cuts the pattern into hard
//                two-tone edges; Bleed 渗边 smears them in ragged threads along the part (ikat dyeing).
//   translucency Natural → Translucency 透光: thin parts lit from behind glow in a deeper version of their color.
// Where it hooks in (MeshStandard/Physical fragment): after <color_fragment> (image, pattern color, holes, depth),
// after <normal_fragment_maps> (bump), after <lights_fragment_end> (translucency).
import * as THREE from "three";
import type { ColorSpec, PatternSpec } from "../plant/spec";
import { ALONG, PATTERN, PATTERN_TYPE } from "./glsl";
import { isSurfacePattern } from "./patterns";
import { TSL, TSL_HELPERS, tslFunction, tslUniforms } from "./tslTextures";
import { patchShader } from "./shaderPatch";

export interface SurfaceOptions {
  image?: { texture: THREE.Texture; project: boolean };
  pattern?: PatternSpec;
  translucency?: number;
  size: number; // the part's length: patterns and projections are measured in part lengths
  bounds?: THREE.Sphere; // part-space bounding sphere: TSL Textures are centered on it (radius → 1)
  round?: boolean; // round part (stem, ball): across is an angle around it (surface patterns wrap without a seam)
}



const VERT_HEAD = /* glsl */ `
#ifdef SF_SURFACE
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec3 vSfS;
#endif
#ifdef SF_IMAGE_WRAP
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vSfUv;
#endif
#ifdef SF_POS
uniform float uSfSize;
#ifdef SF_TSL
uniform vec3 uSfCenter;
uniform float uSfRadius;
varying vec3 vSfLoc;
varying vec3 vSfOff;
#endif
varying vec3 vSfObj;
varying vec3 vSfObjN;
varying vec3 vSfView;
#endif
`;

// After <begin_vertex>: rest position (before any animation moves `transformed`), so patterns stick to the part.
const VERT_MAIN = /* glsl */ `
#ifdef SF_IMAGE_WRAP
vSfUv = vec2(aAcross, aAlong);
#endif
#ifdef SF_POS
{
  vec3 sfOff = vec3(0.0);
  mat4 sfM = modelMatrix;
  #ifdef USE_INSTANCING
    sfOff = instanceMatrix[3].xyz * 7.31; // each copy gets its own stretch of the pattern
    sfM = modelMatrix * instanceMatrix;
  #endif
  vSfObj = position / uSfSize + sfOff;
  #ifdef SF_TSL
    vSfLoc = (position - uSfCenter) / uSfRadius;
    vSfOff = sfOff;
  #endif
  vSfObjN = objectNormal;
  vec3 sfCam = (inverse(sfM) * vec4(cameraPosition, 1.0)).xyz;
  vSfView = (position - sfCam) / uSfSize; // camera → point, in part lengths
  #ifdef SF_SURFACE
  {
    // Surface map: (across, along) instead of the 3D position. 3D patterns get a matching point on a sheet / tube.
    #ifdef SF_ROUND
      vSfS = vec3(cos(6.2831853 * aAcross), sin(6.2831853 * aAcross), aAlong);
      vec3 sfS3 = vec3(vSfS.x * 0.3, aAlong, vSfS.y * 0.3);
    #else
      vSfS = vec3(aAcross, 0.0, aAlong);
      vec3 sfS3 = vec3((aAcross - 0.5) * 0.4, aAlong, 0.0);
    #endif
    vSfObj = sfS3 + sfOff;
    #ifdef SF_TSL
      vSfLoc = sfS3 * 2.0 - vec3(0.0, 1.0, 0.0);
    #endif
  }
  #endif
}
#endif
`;

const FRAG_HEAD = /* glsl */ `
#ifdef SF_IMAGE
uniform sampler2D uSfImage;
#endif
#ifdef SF_IMAGE_WRAP
varying vec2 vSfUv;
#endif
#ifdef SF_POS
uniform float uSfSize, uSfTrip;
#ifdef SF_TSL
varying vec3 vSfLoc;
varying vec3 vSfOff;
#endif
varying vec3 vSfObj;
varying vec3 vSfObjN;
varying vec3 vSfView;
#endif
#ifdef SF_SURFACE
varying vec3 vSfS;
#endif
#ifdef SF_PATTERN
uniform int uSfType;
uniform float uSfScale, uSfAmount, uSfBump, uSfHoles, uSfDepth, uSfFade, uSfGlow, uSfFlow, uSfTime, uSfSharp, uSfBleed;
uniform vec3 uSfColor;
${PATTERN}
// Bleed (ikat): each thread across the part is shifted along it by its own amount, plus a ragged wobble.
float sfBleed(vec2 q) {
  return uSfBleed * ((hash21(vec2(floor(q.x * 10.0), 3.7)) - 0.5) * 0.5 + (noise3(vec3(q.x * 12.0, q.y * 1.5, 0.0)) - 0.5) * 0.6);
}
float sfPattern(vec3 p) {
  // Flow: the solid pattern drifts through the part.
  p += vec3(0.0, uSfTime * uSfFlow * 0.6, uSfTime * uSfFlow * 0.25);
  if (uSfBleed > 0.0) p.y += sfBleed(p.xz + p.zx * 0.7);
  return patternAt(uSfType, p);
}
#ifdef SF_SURFACE
// Surface pattern at this pixel: (across, along) → repeats (a whole number around), Bleed, Flow.
float sfSurface() {
  #ifdef SF_ROUND
    float u = atan(vSfS.y, vSfS.x) / 6.2831853 + 0.5;
  #else
    float u = vSfS.x;
  #endif
  vec2 q = vec2(u * max(1.0, floor(uSfScale + 0.5)), vSfS.z * uSfScale * 2.0);
  q.y -= uSfTime * uSfFlow * 0.6;
  if (uSfBleed > 0.0) q.y += sfBleed(q);
  return surfPattern(uSfType, q);
}
#endif
#ifdef SF_TSL
uniform float uSfP[10];
uniform vec3 uSfC[4];
SF_TSL_CODE
// TSL Texture at a centered part-space point (axes turned so its "up" runs along the part) + this copy's offset.
vec4 sfTsl(vec3 loc, vec3 off) {
  vec3 o = off + vec3(0.0, uSfTime * uSfFlow * 0.6, uSfTime * uSfFlow * 0.25);
  return txPatternSf(loc.zxy, o.zxy, uSfP, uSfC, uSfTime);
}
#endif
#endif
#ifdef SF_TRANS
uniform float uTrans;
#endif
`;

const FRAG_COLOR = /* glsl */ `
#ifdef SF_IMAGE
{
  #ifdef SF_IMAGE_WRAP
    diffuseColor.rgb = texture2D(uSfImage, vSfUv).rgb;
  #else
    vec3 sfW = pow(abs(normalize(vSfObjN)), vec3(4.0));
    sfW /= dot(sfW, vec3(1.0));
    vec3 sfQ = vSfObj * uSfTrip;
    diffuseColor.rgb = texture2D(uSfImage, fract(sfQ.zy)).rgb * sfW.x
                     + texture2D(uSfImage, fract(sfQ.xz)).rgb * sfW.y
                     + texture2D(uSfImage, fract(sfQ.xy)).rgb * sfW.z;
  #endif
}
#endif
#ifdef SF_PATTERN
#ifdef SF_TSL
vec4 sfT = sfTsl(vSfLoc, vSfOff);
float sfPat = sfT.a;
vec3 sfCol = sfT.r < -50.0 ? diffuseColor.rgb : max(sfT.rgb, vec3(0.0)); // −100 = height only: keep the part's color
#else
#ifdef SF_SURFACE
float sfPat = uSfType >= SURFACE_FIRST ? sfSurface() : sfPattern(vSfObj * uSfScale);
#else
float sfPat = sfPattern(vSfObj * uSfScale);
#endif
vec3 sfCol = uSfColor;
#endif
if (uSfSharp > 0.0) { // Sharp: soft → hard two-tone edge
  float sfW = 0.5 * (1.0 - uSfSharp) + 0.015;
  sfPat = smoothstep(0.5 - sfW, 0.5 + sfW, sfPat);
}
if (uSfHoles > 0.0 && sfPat > 1.0 - uSfHoles * 0.95) discard;
#ifdef SF_TSL
diffuseColor.rgb = mix(diffuseColor.rgb, sfCol, uSfAmount); // a TSL Texture is a full color image
#else
diffuseColor.rgb = mix(diffuseColor.rgb, sfCol, sfPat * uSfAmount);
#endif
diffuseColor.a *= 1.0 - sfPat * uSfFade; // Fade: worn, see-through where the pattern is
totalEmissiveRadiance += sfCol * sfPat * uSfGlow;
#ifdef SF_DEPTH
{
  // Look into the part along the view ray; nearer layers count more.
  vec3 sfDir = normalize(vSfView);
  float sfAcc = 0.0;
  for (int i = 1; i <= 6; i++) {
    float k = float(i) / 6.0;
    #ifdef SF_TSL
      sfAcc += sfTsl(vSfLoc + sfDir * k * uSfDepth * 0.6, vSfOff).a * (1.0 - k * 0.7);
    #else
      sfAcc += sfPattern((vSfObj + sfDir * k * uSfDepth * 0.3) * uSfScale) * (1.0 - k * 0.7);
    #endif
  }
  sfAcc = clamp(sfAcc / 3.5, 0.0, 1.0) * uSfDepth;
  diffuseColor.rgb = mix(diffuseColor.rgb, sfCol, sfAcc * 0.6);
  totalEmissiveRadiance += sfCol * sfAcc * (0.5 + uSfGlow * 1.5);
}
#endif
#endif
`;

const FRAG_BUMP = /* glsl */ `
#ifdef SF_BUMP
{
  // Same idea as three's bump map (perturbNormalArb), with the pattern as the height (in meters).
  float sfH = sfPat * uSfBump * uSfSize * 0.02;
  vec3 sfSx = dFdx(-vViewPosition), sfSy = dFdy(-vViewPosition);
  vec3 sfR1 = cross(sfSy, normal), sfR2 = cross(normal, sfSx);
  float sfDet = dot(sfSx, sfR1) * faceDirection;
  vec3 sfGrad = sign(sfDet) * (dFdx(sfH) * sfR1 + dFdy(sfH) * sfR2);
  normal = normalize(abs(sfDet) * normal - sfGrad);
}
#endif
`;

const FRAG_TRANS = /* glsl */ `
#if defined(SF_TRANS) && NUM_DIR_LIGHTS > 0
{
  vec3 trV = normalize(vViewPosition); // surface → camera
  vec3 trColor = diffuseColor.rgb * mix(vec3(1.0), diffuseColor.rgb, 0.6) * 1.8; // deeper, like light through a sheet
  for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
    vec3 trL = directionalLights[i].direction; // surface → light (view space)
    float back = max(dot(-normal, trL), 0.0); // the light hits the other side
    float through = pow(max(dot(-trV, trL), 0.0), 3.0); // looking toward the light through the part
    reflectedLight.directDiffuse += directionalLights[i].color * trColor * uTrans * back * (0.35 + 0.65 * through) * RECIPROCAL_PI * 2.0;
  }
}
#endif
`;

/** Adds the enabled features to a MeshStandard / MeshPhysical (all) or MeshMatcap (image only) material. */
export function applySurface(material: THREE.Material, o: SurfaceOptions) {
  const pat = o.pattern && o.pattern.type !== "none" ? o.pattern : undefined;
  const trans = o.translucency ?? 0;
  if (!o.image && !pat && trans <= 0) return;
  const defs: string[] = [];
  if (o.image) defs.push("SF_IMAGE", o.image.project ? "SF_IMAGE_PROJECT" : "SF_IMAGE_WRAP");
  const tsl = pat && TSL[pat.type] ? pat.type : null;
  if (pat) {
    defs.push("SF_PATTERN");
    if (tsl) defs.push("SF_TSL");
    if (pat.bump > 0) defs.push("SF_BUMP");
    if (pat.depth > 0) defs.push("SF_DEPTH");
  }
  if (pat || o.image?.project) defs.push("SF_POS");
  if (pat && (pat.map === "surface" || isSurfacePattern(pat.type))) {
    defs.push("SF_SURFACE");
    if (o.round) defs.push("SF_ROUND");
  }
  if (trans > 0) defs.push("SF_TRANS");
  const uniforms: Record<string, { value: unknown }> = {
    uSfSize: { value: Math.max(o.size, 0.01) },
    uSfTrip: { value: 1.5 },
  };
  if (o.image) uniforms.uSfImage = { value: o.image.texture };
  if (pat) {
    Object.assign(uniforms, {
      uSfType: { value: PATTERN_TYPE[pat.type] },
      uSfScale: { value: pat.scale },
      uSfAmount: { value: pat.amount },
      uSfBump: { value: pat.bump },
      uSfHoles: { value: pat.holes },
      uSfDepth: { value: pat.depth },
      uSfColor: { value: new THREE.Color(pat.color) },
      uSfFade: { value: pat.fade },
      uSfGlow: { value: pat.glow },
      uSfFlow: { value: pat.flow },
      uSfSharp: { value: pat.sharp ?? 0 },
      uSfBleed: { value: pat.bleed ?? 0 },
      uSfTime: { value: 0 },
    });
    if (tsl) {
      const { P, C } = tslUniforms(tsl, pat.params, pat.colors, linear);
      uniforms.uSfP = { value: P };
      uniforms.uSfC = { value: C.map((c) => new THREE.Vector3(...c)) };
      uniforms.uSfCenter = { value: o.bounds ? o.bounds.center.clone() : new THREE.Vector3() };
      uniforms.uSfRadius = { value: o.bounds && o.bounds.radius > 0 ? o.bounds.radius : Math.max(o.size, 0.01) * 0.5 };
    }
    material.userData.surfaceTime = uniforms.uSfTime; // Plant.tsx advances it every frame (Flow)
    // Animation → Pattern raises Flow while it runs (tickMaterials, partMaterial.ts); base = the set Flow.
    material.userData.surfaceFlow = Object.assign(uniforms.uSfFlow as { value: number }, { base: pat.flow });
    if (pat.fade > 0) material.transparent = true;
  }
  if (trans > 0) uniforms.uTrans = { value: trans };
  const define = defs.map((d) => `#define ${d}`).join("\n");
  const head = tsl ? FRAG_HEAD.replace("SF_TSL_CODE", `${TSL_HELPERS}\n${tslFunction(tsl, "txPatternSf")}`) : FRAG_HEAD.replace("SF_TSL_CODE", "");
  patchShader(material, `surface-${defs.join("-")}-${tsl ?? ""}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${define}\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${define}\n${head}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAG_COLOR}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${FRAG_BUMP}`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${FRAG_TRANS}`);
  });
}

/**
 * Texture for Color → Image: the picture squeezed into pixels × pixels (stretched to the part like a sticker), drawn
 * with hard pixel edges. No picture yet → a pixel pattern from the part's ramp, so the option shows something.
 */
export function makePixelTexture(c: ColorSpec): THREE.CanvasTexture {
  const n = Math.max(2, Math.round(c.pixels));
  const canvas = document.createElement("canvas");
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (c.image) {
    const img = new Image();
    img.onload = () => {
      ctx.imageSmoothingEnabled = true; // average while shrinking; the texture itself stays crisp
      ctx.drawImage(img, 0, 0, n, n);
      tex.needsUpdate = true;
    };
    img.src = c.image;
  } else {
    // Placeholder: rings of the ramp colors around the middle, in pixels.
    const ramp = c.ramp.length ? c.ramp : ["#ffffff", "#000000"];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const d = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2);
        ctx.fillStyle = ramp[Math.min(ramp.length - 1, Math.floor((d * ramp.length * 1.2) % ramp.length))];
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return tex;
}

/** Hex color → linear RGB (the shader works in linear, like three's Color). */
function linear(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}
