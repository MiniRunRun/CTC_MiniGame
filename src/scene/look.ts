// Drawn looks (画风材质): Material Style options that make a part look printed / drawn / low-res instead of real.
// Each is a normal lit material (MeshStandardMaterial with part color + surface, so Image / Pattern / Translucency
// still work) whose final pixel color is redrawn at the end of the fragment shader:
//   halftone 网点  CMYK dots on screen grids (rotated per ink), dot size from this pixel's color, on paper
//   dither  抖动   brightness → `levels` steps between Ink (dark) and Paper (light), picked by a Bayer 8×8 pattern
//   paint   绘画   shading cut into a few bands with noisy, brush-like edges + streaks along the part
//   ink     水墨   dark outline where the surface turns away (silhouette) + flat bands washed onto paper
//   toon    木刻卡通 woodblock-print cel shading (Codrops "Still"): the light cut into 2–4 flat bands whose edges are
//                  pushed around by noise like a cut block, cool shadow tint, warm paper-white highlight, an ink
//                  outline and paper fibers
//   pixel   像素   flat shading, vertices snapped to a `size`-px screen grid, each channel cut to `levels` steps
//   ps1            vertices snapped to a ~240-line grid, 15-bit color with an ordered dither
//   airbrush 喷枪  soft sprayed shading from Ink (dark) through the part color to Paper (light), a glow where the
//                  surface turns away, and 1 – 4 thin contour lines in their own colors running parallel to the edge
//                  (silhouette, and the rim of thin blades), measured in screen pixels — after the owner's
//                  airbrush poster reference
// Screen-space patterns use gl_FragCoord, so dots / pixels stay the same size on screen.
// Motion (Animation → Pattern, uLkTime = the pattern clock, 0 = still):
//   halftone  dots breathe in rings spreading from the middle of the screen, grids turn slowly
//   dither    the Bayer pattern re-rolls 12 times a second, like an old screen
//   paint     brush noise and streaks drift, so strokes change direction
//   ink       outline "boils" (hand-drawn animation: the wobble re-draws 8 times a second)
//   toon      a light wave sweeps over the part, pushing the band edges along
//   pixel     the pixel size swells and shrinks
//   ps1       vertices jitter between grid cells 15 times a second
// The slight motion every flower of the player site has (alive.ts) sets uLkFull to 0: nothing jumps, changes size or is drawn anew
// in steps; dither, pixel and ps1 get a light that drifts over them instead, and the others move less.
import * as THREE from "three";
import { AIRBRUSH_DEFAULT, AIRBRUSH_LINE_COLORS, type LookSpec, type MaterialType } from "../plant/spec";
import { HASH, NOISE } from "./glsl";
import { patchShader, patternTime } from "./shaderPatch";

export const LOOKS = ["halftone", "dither", "paint", "ink", "toon", "pixel", "ps1", "airbrush"] as const;
export type LookType = (typeof LOOKS)[number];
export const isLook = (t: MaterialType): t is LookType => (LOOKS as readonly string[]).includes(t);
const MODE: Record<LookType, number> = { halftone: 1, dither: 2, paint: 3, ink: 4, pixel: 5, ps1: 6, toon: 7, airbrush: 8 };

export interface LookUniforms {
  uLkRes: { value: THREE.Vector2 };
  uLkFull: { value: number };
}

const VERT_HEAD = /* glsl */ `
${HASH}
uniform vec2 uLkRes;
uniform float uLkSize, uLkScale, uLkTime, uLkFull;
varying vec3 vLkObj;
#ifdef LOOK_EDGE
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying float vLkAcross;
#endif
`;
const VERT_POS = /* glsl */ `
vLkObj = position / uLkScale;
#ifdef LOOK_EDGE
  vLkAcross = aAcross;
#endif
#ifdef USE_INSTANCING
  vLkObj += instanceMatrix[3].xyz * 3.17;
#endif
`;
// End of main: snap to a screen grid (pixel: `size` px cells; ps1: 214×120 cells).
const VERT_SNAP = /* glsl */ `
  {
    #if LOOK_MODE == 5
      float lkS = uLkSize * (1.0 + 0.9 * uLkFull * (0.5 - 0.5 * cos(uLkTime * 1.6))); // pixel size swells
      vec2 lkG = uLkRes / lkS;
    #else
      vec2 lkG = vec2(214.0, 120.0);
    #endif
    vec2 lkH = lkG * 0.5;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * lkH + 0.5) / lkH * gl_Position.w;
    #if LOOK_MODE == 6
      // PS1 jitter: each vertex hops up to a cell, re-rolled 15 times a second (only while moving)
      float lkF = floor(uLkTime * 15.0);
      vec2 lkJ = vec2(hash21(position.xy * 91.7 + position.z * 13.1 + lkF), hash21(position.yz * 57.3 + lkF + 4.1)) - 0.5;
      gl_Position.xy += lkJ * uLkFull * step(0.001, uLkTime) * 1.6 / lkH * gl_Position.w;
    #endif
  }
}
`;

const FRAG_HEAD = /* glsl */ `
uniform float uLkFull, uLkSize, uLkLevels, uLkOutline, uLkTime, uLkGap, uLkGlow, uLkLineN, uLkMetal;
uniform vec3 uLkLines[4];
uniform vec3 uLkPaper, uLkInk;
uniform vec2 uLkRes;
varying vec3 vLkObj;
#ifdef LOOK_EDGE
varying float vLkAcross;
#endif
${HASH}
${NOISE}
float lkLuma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
float lkBayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 8.0));
  int m[64] = int[](0,32,8,40,2,34,10,42, 48,16,56,24,50,18,58,26, 12,44,4,36,14,46,6,38, 60,28,52,20,62,30,54,22,
                    3,35,11,43,1,33,9,41, 51,19,59,27,49,17,57,25, 15,47,7,39,13,45,5,37, 63,31,55,23,61,29,53,21);
  return (float(m[q.y * 8 + q.x]) + 0.5) / 64.0;
}
// One ink's dot (0–1) at screen pixel px on a grid rotated by angle a, for ink amount v.
float lkDot(vec2 px, float a, float v) {
  a += uLkTime * 0.08; // grids turn slowly
  mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 p = r * px;
  vec2 cell = (floor(p / uLkSize) + 0.5) * uLkSize;
  // breathing rings spreading out from the middle of the screen
  float br = 1.0 + mix(0.08, 0.22, uLkFull) * sin(uLkTime * 3.0 - length(px - uLkRes * 0.5) * 0.025) * step(0.001, uLkTime);
  float rad = sqrt(clamp(v, 0.0, 1.0)) * uLkSize * 0.62 * br;
  return 1.0 - smoothstep(rad - 0.8, rad + 0.8, length(p - cell));
}
// Brightness cut into uLkLevels bands; c keeps its hue.
vec3 lkBands(vec3 c, float shift) {
  float l = max(lkLuma(c), 1e-3);
  float q = clamp(floor((l + shift) * uLkLevels) / (uLkLevels - 1.0), 0.05, 1.2);
  return c * (q / l);
}
`;

// Runs last (after three's color-space conversion), on gl_FragColor.rgb in output sRGB.
const FRAG_LOOK = /* glsl */ `
{
  vec3 lkC = clamp(gl_FragColor.rgb, 0.0, 1.0);
  vec2 px = gl_FragCoord.xy;
  #if LOOK_MODE == 2 || LOOK_MODE == 5 || LOOK_MODE == 6
    lkC *= 1.0 + 0.16 * (1.0 - uLkFull) * step(0.001, uLkTime) * sin(uLkTime * 2.5 - dot(vLkObj, vec3(0.5, 1.0, 0.3)) * 3.0);
  #endif
  #if LOOK_MODE == 1
    float k = 1.0 - max(max(lkC.r, lkC.g), lkC.b);
    vec3 cmy = (1.0 - lkC - k) / max(1.0 - k, 1e-3);
    vec3 o = uLkPaper;
    o *= mix(vec3(1.0), vec3(0.0, 0.68, 0.94), lkDot(px, 0.2618, cmy.x));
    o *= mix(vec3(1.0), vec3(0.93, 0.0, 0.55), lkDot(px, 1.309, cmy.y));
    o *= mix(vec3(1.0), vec3(1.0, 0.93, 0.0), lkDot(px, 0.0, cmy.z));
    o = mix(o, uLkInk, lkDot(px, 0.7854, k) * 0.92);
    lkC = o;
  #elif LOOK_MODE == 2
    vec2 cell = floor(px / max(1.0, floor(uLkSize * 0.5)));
    float lkF = floor(uLkTime * 12.0); // re-roll the pattern 12× a second
    cell += floor(vec2(hash21(vec2(lkF, 1.3)), hash21(vec2(lkF, 7.9))) * 8.0) * step(0.001, uLkTime) * uLkFull;
    float t = clamp(lkLuma(lkC), 0.0, 1.0) * (uLkLevels - 1.0);
    float f = fract(t);
    float lv = (floor(t) + (f > lkBayer(cell) ? 1.0 : 0.0)) / (uLkLevels - 1.0);
    lkC = mix(uLkInk, uLkPaper, lv);
  #elif LOOK_MODE == 3
    // Brush: band edges pushed around by noise, plus streaks running along the part.
    vec3 lkD = vec3(uLkTime * 0.25, uLkTime * 0.4, uLkTime * 0.15); // strokes drift and turn
    float n = noise3(vLkObj * 3.0 + lkD) - 0.5;
    float streak = noise3(vLkObj * vec3(2.0, 14.0, 2.0) + vec3(n) + lkD.yxz);
    lkC = lkBands(lkC, n * 0.25);
    lkC *= 0.88 + 0.24 * streak;
    lkC = mix(lkC, lkC * uLkPaper, 0.3);
    lkC *= 0.95 + 0.05 * hash21(floor(px / 2.0));
  #elif LOOK_MODE == 4
    vec3 lkN = normalize(normal);
    float facing = abs(dot(lkN, normalize(vViewPosition)));
    float wobble = (noise3(vLkObj * 4.0 + floor(uLkTime * mix(4.0, 8.0, uLkFull)) * 7.13) - 0.5) * (0.12 + 0.08 * uLkFull * step(0.001, uLkTime)); // boiling line
    float line = 1.0 - smoothstep(uLkOutline * 0.5 + wobble, uLkOutline * 0.5 + wobble + 0.06, facing);
    #ifdef LOOK_EDGE
      // Thin blades have no silhouette to find: draw their rim (aAcross near 0 or 1) instead.
      float rim = min(vLkAcross, 1.0 - vLkAcross);
      line = max(line, 1.0 - smoothstep(uLkOutline * 0.08, uLkOutline * 0.08 + fwidth(rim) * 1.5, rim + wobble * 0.1));
    #endif
    vec3 wash = uLkPaper * mix(vec3(1.0), lkBands(lkC, 0.0), 0.8);
    lkC = mix(wash, uLkInk, line);
  #elif LOOK_MODE == 7
    // How lit this pixel is = lit color ÷ its own base color (both in output sRGB), so the bands follow the light,
    // not how dark the paint is. Band edges wobble with two octaves of noise, like a cut woodblock.
    vec3 alb = pow(clamp(diffuseColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
    float shade = lkLuma(lkC) / max(lkLuma(alb), 0.03);
    // a light wave sweeping over the part pushes the band edges along
    shade *= 1.0 + mix(0.15, 0.35, uLkFull) * sin(uLkTime * 1.4 - dot(vLkObj, vec3(0.5, 1.0, 0.3)) * 2.5) * step(0.001, uLkTime);
    float n = noise3(vLkObj * 3.0) * 0.65 + noise3(vLkObj * 9.0) * 0.35 - 0.5;
    float steps = clamp(uLkLevels, 2.0, 4.0);
    float band = clamp(floor(shade * 0.85 * (steps - 1.0) + 0.5 + n * 0.7), 0.0, steps - 1.0) / (steps - 1.0);
    vec3 shadowC = alb * vec3(0.55, 0.58, 0.82); // cool, a little blue-violet, like printed shadow ink
    vec3 litC = mix(alb, uLkPaper, 0.08);
    lkC = mix(shadowC, litC, band);
    // Highlight: a small warm paper-white patch where the light is strongest.
    lkC = mix(lkC, uLkPaper, 0.45 * step(1.25 + n * 0.3, shade));
    // Outline: silhouette, and the rim of thin blades.
    vec3 lkN = normalize(normal);
    float facing = abs(dot(lkN, normalize(vViewPosition)));
    float line = 1.0 - smoothstep(uLkOutline * 0.4 + n * 0.1, uLkOutline * 0.4 + n * 0.1 + 0.05, facing);
    #ifdef LOOK_EDGE
      float rim = min(vLkAcross, 1.0 - vLkAcross);
      line = max(line, 1.0 - smoothstep(uLkOutline * 0.06, uLkOutline * 0.06 + fwidth(rim) * 1.5, rim + n * 0.01));
    #endif
    lkC = mix(lkC, uLkInk, line * 0.9);
    // Paper fibers: fine streaks on screen, very faint.
    float fib = noise3(vec3(px * vec2(0.9, 0.12), 0.0));
    lkC *= 0.96 + 0.06 * fib;
  #elif LOOK_MODE == 8
    // Airbrush: how lit (lit ÷ base color, like Toon) sprayed smoothly from Ink through the part color to Paper.
    vec3 alb = pow(clamp(diffuseColor.rgb, 0.0, 1.0), vec3(1.0 / 2.2));
    float shade = lkLuma(lkC) / max(lkLuma(alb), 0.03);
    shade *= 1.0 + mix(0.15, 0.3, uLkFull) * sin(uLkTime * 1.2 - dot(vLkObj, vec3(0.4, 1.0, 0.2)) * 2.0) * step(0.001, uLkTime); // light drifts
    float s = smoothstep(0.08, 1.3, shade);
    vec3 c = s < 0.5 ? mix(uLkInk, alb, smoothstep(0.0, 1.0, s * 2.0)) : mix(alb, uLkPaper, smoothstep(0.0, 1.0, s * 2.0 - 1.0));
    vec3 lkN = normalize(normal);
    float facing = abs(dot(lkN, normalize(vViewPosition)));
    // Airbrushed chrome: the surface mirrors a painted world — sky darkening upward to a hard bright horizon,
    // a dark band just below it, then the ground lightening toward the bottom — with a hot glint.
    vec3 rv = reflect(-normalize(vViewPosition), lkN * (gl_FrontFacing ? 1.0 : -1.0));
    vec3 rw = normalize((vec4(rv, 0.0) * viewMatrix).xyz); // view → world, so the horizon stays level
    float hy = rw.y + (noise3(vLkObj * 1.5) - 0.5) * 0.22; // hand-painted wobble of the horizon
    vec3 sky = mix(uLkPaper, mix(alb, uLkInk, 0.45), smoothstep(0.02, 0.85, hy));
    vec3 gnd = mix(uLkInk, mix(alb, uLkPaper, 0.35), smoothstep(-0.05, -0.9, hy));
    vec3 chrome = hy > 0.0 ? sky : gnd;
    chrome = mix(chrome, uLkPaper * 1.15, 1.0 - smoothstep(0.0, 0.035, abs(hy - 0.012))); // horizon line
    chrome = mix(chrome, mix(chrome, uLkInk, 0.6), (1.0 - s) * 0.45); // still shaded by the light
    float glint = pow(max(dot(rw, normalize(vec3(-0.45, 0.75, 0.5))), 0.0), 90.0);
    chrome += glint * 1.4;
    c = mix(c, chrome, uLkMetal);
    c += (hash21(px) - 0.5) * 0.018; // the finest spray grain
    c = mix(c, uLkPaper, uLkGlow * pow(1.0 - facing, 3.0)); // light glowing round the edge
    // Distance from the edge in screen pixels: silhouette (facing → 0) and, for thin blades, the rim.
    float d = facing / max(fwidth(facing), 1e-4);
    #ifdef LOOK_EDGE
      float rim = min(vLkAcross, 1.0 - vLkAcross);
      d = min(d, rim / max(fwidth(rim), 1e-4));
    #endif
    float lw = 1.0 + uLkOutline * 4.0, lp = lw + uLkGap * 6.0;
    float li = floor(d / lp), lin = d - li * lp;
    if (li < uLkLineN) {
      float a = 1.0 - smoothstep(lw - 0.6, lw + 0.4, lin);
      c = mix(c, uLkLines[int(li)], a);
    }
    lkC = c;
  #elif LOOK_MODE == 5
    lkC = floor(lkC * (uLkLevels - 1.0) + 0.5) / (uLkLevels - 1.0);
  #else
    vec2 cell = floor(px / max(1.0, floor(uLkRes.y / 240.0)));
    lkC = floor((lkC + (lkBayer(cell * 2.0) - 0.5) / 31.0) * 31.0 + 0.5) / 31.0;
  #endif
  gl_FragColor.rgb = clamp(lkC, 0.0, 1.0);
}
`;

const srgbVec = (hex: string) => {
  const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  return new THREE.Vector3(c.r, c.g, c.b);
};

/** Adds the drawn look to a Natural-style material. `size` = part length (brush noise scale). `blade` = a thin
 *  double-sided sheet (petal, leaf, sepal): Ink and Toon outline its rim from aAcross. */
export function applyLook(material: THREE.MeshStandardMaterial, type: LookType, look: LookSpec, size: number, blade = false) {
  const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const u = {
    uLkRes: { value: new THREE.Vector2(1, 1) },
    uLkSize: { value: look.size * dpr },
    uLkScale: { value: Math.max(size, 1e-3) * 0.5 },
    uLkLevels: { value: Math.max(2, look.levels) },
    uLkOutline: { value: look.outline },
    uLkPaper: { value: srgbVec(look.paper) },
    uLkInk: { value: srgbVec(look.ink) },
    uLkTime: patternTime(material),
    uLkFull: { value: 1 },
    uLkLines: { value: [0, 1, 2, 3].map((i) => srgbVec((look.lines ?? AIRBRUSH_DEFAULT.lines)[i] ?? AIRBRUSH_LINE_COLORS[i])) },
    uLkLineN: { value: Math.min(4, (look.lines ?? AIRBRUSH_DEFAULT.lines).length) },
    uLkGap: { value: look.gap ?? AIRBRUSH_DEFAULT.gap },
    uLkGlow: { value: look.glow ?? AIRBRUSH_DEFAULT.glow },
    uLkMetal: { value: look.metal ?? AIRBRUSH_DEFAULT.metal },
  };
  material.userData.look = u; // Plant.tsx keeps uLkRes = drawing buffer size
  if (type === "pixel") material.flatShading = true;
  const snap = type === "pixel" || type === "ps1";
  patchShader(material, `look-${type}${blade ? "-blade" : ""}`, (shader) => {
    Object.assign(shader.uniforms, u);
    const def = `#define LOOK_MODE ${MODE[type]}\n${blade && (type === "ink" || type === "toon" || type === "airbrush") ? "#define LOOK_EDGE\n" : ""}`;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${def}${VERT_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_POS}`);
    if (snap) shader.vertexShader = shader.vertexShader.replace(/}\s*$/, VERT_SNAP);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${def}${FRAG_HEAD}`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${FRAG_LOOK}`);
  });
}
