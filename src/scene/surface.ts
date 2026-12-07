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
//   translucency Natural → Translucency 透光: thin parts lit from behind glow in a deeper version of their color.
// Where it hooks in (MeshStandard/Physical fragment): after <color_fragment> (image, pattern color, holes, depth),
// after <normal_fragment_maps> (bump), after <lights_fragment_end> (translucency).
import * as THREE from "three";
import type { ColorSpec, PatternSpec } from "../plant/spec";
import { HASH, NOISE } from "./glsl";
import { patchShader } from "./shaderPatch";

export interface SurfaceOptions {
  image?: { texture: THREE.Texture; project: boolean };
  pattern?: PatternSpec;
  translucency?: number;
  size: number; // the part's length: patterns and projections are measured in part lengths
}

const PATTERN_TYPE = { none: 0, noise: 1, cells: 2, spots: 3, scales: 4, cracks: 5, marble: 6, wood: 7 } as const;

const VERT_HEAD = /* glsl */ `
#ifdef SF_IMAGE_WRAP
attribute float aAlong;
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec2 vSfUv;
#endif
#ifdef SF_POS
uniform float uSfSize;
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
  vSfObjN = objectNormal;
  vec3 sfCam = (inverse(sfM) * vec4(cameraPosition, 1.0)).xyz;
  vSfView = (position - sfCam) / uSfSize; // camera → point, in part lengths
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
varying vec3 vSfObj;
varying vec3 vSfObjN;
varying vec3 vSfView;
#endif
#ifdef SF_PATTERN
uniform int uSfType;
uniform float uSfScale, uSfAmount, uSfBump, uSfHoles, uSfDepth, uSfFade, uSfGlow, uSfFlow, uSfTime;
uniform vec3 uSfColor;
${HASH}
${NOISE}
vec3 sfHash3(vec3 p) {
  p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
  return fract(sin(p) * 43758.5453);
}
float sfFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}
// Distances to the nearest and second-nearest random point (Worley / Voronoi).
vec2 sfCells(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 r = g + sfHash3(i + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return sqrt(vec2(d1, d2));
}
float sfPattern(vec3 p) {
  p += vec3(0.0, uSfTime * uSfFlow * 0.6, uSfTime * uSfFlow * 0.25); // Flow: the solid pattern drifts through the part
  if (uSfType == 1) return smoothstep(0.3, 0.75, sfFbm(p));
  if (uSfType == 6) { // marble: stripes bent by noise, kept to thin veins
    float v = abs(sin(p.x * 1.5 + p.y * 0.7 + sfFbm(p * 0.8) * 6.0));
    return pow(1.0 - v, 6.0);
  }
  if (uSfType == 7) { // wood: rings around the part's length axis, wobbled by noise
    float r = length(p.yz) * 1.5 + sfFbm(p * vec3(0.3, 1.2, 1.2)) * 0.8;
    return smoothstep(0.55, 0.95, fract(r));
  }
  if (uSfType == 5) { // cracks: thin wavy lines where cells meet, big cracks + finer ones between
    vec3 q = p + (vec3(sfFbm(p), sfFbm(p + 5.2), sfFbm(p + 9.7)) - 0.5) * 0.6;
    vec2 a = sfCells(q), b = sfCells(q * 2.7 + 3.0);
    return max(1.0 - smoothstep(0.0, 0.05, a.y - a.x), (1.0 - smoothstep(0.0, 0.04, b.y - b.x)) * 0.6);
  }
  vec2 c = sfCells(p);
  if (uSfType == 2) return 1.0 - smoothstep(0.0, 0.09, c.y - c.x); // thin lines where two cells meet
  if (uSfType == 4) return pow(c.x / c.y, 1.6); // scales: 0 at each cell's middle → 1 at its rim
  return 1.0 - smoothstep(0.28, 0.36, c.x); // round spots at the cell centers
}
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
float sfPat = sfPattern(vSfObj * uSfScale);
if (uSfHoles > 0.0 && sfPat > 1.0 - uSfHoles * 0.95) discard;
diffuseColor.rgb = mix(diffuseColor.rgb, uSfColor, sfPat * uSfAmount);
diffuseColor.a *= 1.0 - sfPat * uSfFade; // Fade: worn, see-through where the pattern is
totalEmissiveRadiance += uSfColor * sfPat * uSfGlow;
#ifdef SF_DEPTH
{
  // Look into the part along the view ray; nearer layers count more.
  vec3 sfDir = normalize(vSfView);
  float sfAcc = 0.0;
  for (int i = 1; i <= 6; i++) {
    float k = float(i) / 6.0;
    sfAcc += sfPattern((vSfObj + sfDir * k * uSfDepth * 0.3) * uSfScale) * (1.0 - k * 0.7);
  }
  sfAcc = clamp(sfAcc / 3.5, 0.0, 1.0) * uSfDepth;
  diffuseColor.rgb = mix(diffuseColor.rgb, uSfColor, sfAcc * 0.6);
  totalEmissiveRadiance += uSfColor * sfAcc * (0.5 + uSfGlow * 1.5);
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
  if (pat) {
    defs.push("SF_PATTERN");
    if (pat.bump > 0) defs.push("SF_BUMP");
    if (pat.depth > 0) defs.push("SF_DEPTH");
  }
  if (pat || o.image?.project) defs.push("SF_POS");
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
      uSfTime: { value: 0 },
    });
    material.userData.surfaceTime = uniforms.uSfTime; // Plant.tsx advances it every frame (Flow)
    if (pat.fade > 0) material.transparent = true;
  }
  if (trans > 0) uniforms.uTrans = { value: trans };
  const define = defs.map((d) => `#define ${d}`).join("\n");
  patchShader(material, `surface-${defs.join("-")}`, (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${define}\n${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${define}\n${FRAG_HEAD}`)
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
