// Hydra 故障纹理 material: the Hydra-style glitch chain (same steps as the screen effect, scene/glitchFx.ts) drawn
// ON the part, in its own surface coordinates (across × along, like Pattern → Map "surface"), so the texture
// sticks to the flower: bands run across each blade from base to tip and wrap round stems and balls.
//   coordinates: warp → repeat → cut into rows / rectangles and shift some → thin bands step → drag → pixel blocks
//   value:       generated noise / bands / cells, optionally mixed with the part's light and shade
//   color:       contrast → invert → dither → posterize → palette → stripes → grain
// A still image like the other materials: it moves only with Animation → Pattern (uTime from tickMaterials), and
// the cut layout then jumps `fps` times a second.
// Vertex part like glitchMaterial.ts, so animation / mix / wither / bloom patches and instancing all work.
import * as THREE from "three";
import { HYDRA_MATERIAL_DEFAULT, type GlitchFxSpec } from "../plant/spec";
import { ALONG, PATTERN } from "./glsl";
import { GLITCH_FX_PRESETS } from "./glitchFx";

const MAX_COLORS = 6;
const SOURCE_ID = { scene: 0, noise: 1, osc: 2, voronoi: 3 } as const;

const vertexShader = /* glsl */ `
#include <common>
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec2 vHyS; // (across 0–1, along 0–1)
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vNormalV = normalize(transformedNormal);
  vViewPos = -mvPosition.xyz;
  vHyS = vec2(aAcross, aAlong);
}`;

const fragmentShader = /* glsl */ `
uniform float uTime, uHyRound, uHySeed, uHyFps;
uniform int uHySource;
uniform float uHyMix, uHyGenScale, uHyWarp, uHyWarpScale, uHyFlow;
uniform float uHyRepX, uHyRepY, uHyCols, uHyRows, uHyBlocks, uHyShift;
uniform float uHyDrag, uHyCellsX, uHyCellsY, uHySteps, uHyStepAmt;
uniform float uHyBlock, uHyBlocky;
uniform vec3 uHyPal[${MAX_COLORS}];
uniform int uHyPalN;
uniform float uHyLevels, uHyContrast, uHyOffset, uHyInvert, uHyDither;
uniform float uHyStripes, uHyStripeW, uHyStripeFrom, uHyGrain;
uniform vec3 uHyStripeColor;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec2 vHyS;
${PATTERN}

float hyStep() { return uHyFps > 0.0 ? floor(uTime * uHyFps) : 0.0; }
float hyRnd(vec2 p) { return hash21(p + vec2(uHySeed * 17.31, hyStep() * 3.17 + uHySeed)); }

float hyBayer(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}

// Generated value at surface point uv. Round parts read it on a circle, so the wrap has no seam.
float hyGen(vec2 uv) {
  vec3 p = uHyRound > 0.5 ? vec3(cos(6.2831853 * uv.x) * 0.25, sin(6.2831853 * uv.x) * 0.25, uv.y) : vec3(uv.x * 0.5, 0.0, uv.y);
  p *= uHyGenScale;
  p.x += p.z * 0.6; // slight diagonal lean: streaks run slantwise, as in the owner's reference
  float t = uTime * uHyFlow;
  if (uHySource == 2) return 0.5 + 0.5 * sin(6.2831853 * (p.z + p.x + t * 0.5));
  if (uHySource == 3) return clamp(sfCells(p + vec3(0.0, t * 0.3, 0.0)).x, 0.0, 1.0);
  return sfFbm(p + vec3(0.0, t * 0.5, 0.0));
}

void main() {
  vec3 n = normalize(vNormalV);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vViewPos);
  float light = clamp(0.15 + 0.65 * max(dot(n, normalize(vec3(-0.4, 0.8, 0.5))), 0.0) + 0.25 * abs(dot(n, v)), 0.0, 1.0);

  vec2 s = vHyS;      // fixed surface position: where rows / rectangles are
  vec2 uv = vHyS;     // the position we read the texture from (gets bent, cut and shifted)

  // Warp (Hydra modulate).
  if (uHyWarp > 0.0) {
    float t = uTime * uHyFlow * 0.5;
    vec3 q = vec3(uv * uHyWarpScale, t);
    uv += (vec2(noise3(q), noise3(q + 7.3)) - 0.5) * uHyWarp * 0.6;
  }
  uv *= vec2(uHyRepX, uHyRepY);

  // Cut into rows along the part (uneven heights) and columns across; some pieces read from elsewhere.
  float row = floor((s.y + (hyRnd(vec2(floor(s.y * uHyRows), 9.0)) - 0.5) * 0.6 / uHyRows) * uHyRows);
  float col = floor(s.x * uHyCols);
  vec2 cell = vec2(col, row);
  if (hyRnd(cell) < uHyBlocks) uv += (vec2(hyRnd(cell + 1.7), hyRnd(cell + 4.1)) - 0.5) * 2.0 * uHyShift;

  // Thin bands step sideways.
  float band = floor(s.y * uHySteps);
  if (uHySteps > 0.5 && hyRnd(vec2(band, 21.0)) < 0.5) uv.x += (hyRnd(vec2(band, 33.0)) - 0.5) * 2.0 * uHyStepAmt;

  // Drag: in some rows, snap to wide flat cells (long bars along the cut).
  if (hyRnd(vec2(row, 57.0)) < uHyDrag) {
    vec2 cells = vec2(uHyCellsX, uHyCellsY);
    uv = (floor(uv * cells) + 0.5) / cells;
  }

  // Pixel blocks: some square tiles of the surface flattened to one value (all at Blocks 100% = pixelated edges).
  if (uHyBlocky > 0.0) {
    vec2 tile = floor(s / uHyBlock);
    if (hyRnd(tile + 0.5) < uHyBlocky) uv = (floor(uv / uHyBlock) + 0.5) * uHyBlock;
  }

  float val = mix(light, hyGen(uv), uHyMix);

  // Color.
  val = clamp((val - 0.5) * uHyContrast + 0.5 + uHyOffset, 0.0, 1.0);
  if (uHyInvert > 0.5) val = 1.0 - val;
  val += (hyBayer(gl_FragCoord.xy) - 0.5) * uHyDither / uHyLevels;
  float level = clamp(floor(val * uHyLevels), 0.0, uHyLevels - 1.0);
  float k = uHyLevels > 1.0 ? level / (uHyLevels - 1.0) : 0.0;
  int idx = int(floor(k * float(uHyPalN - 1) + 0.5));
  vec3 col3 = uHyPal[0];
  for (int i = 1; i < ${MAX_COLORS}; i++) if (i == idx) col3 = uHyPal[i];

  // Fine lines along the part, on the higher levels (count across = 160 / width).
  if (uHyStripes > 0.0 && level >= uHyStripeFrom) {
    float st = step(0.5, fract(s.x * 160.0 / uHyStripeW));
    col3 = mix(col3, uHyStripeColor, st * uHyStripes);
  }
  col3 += (hash21(gl_FragCoord.xy + hyStep() * 7.0) - 0.5) * uHyGrain * 0.2;
  gl_FragColor = vec4(clamp(col3, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}`;

/** `round`: the part goes round (stem, ball, bud) — across is an angle, so the texture closes without a seam. */
export function makeHydraMaterial(spec: GlitchFxSpec | undefined, doubleSide = false, round = false): THREE.ShaderMaterial {
  const g = spec ?? HYDRA_MATERIAL_DEFAULT;
  const lin = (hex: string) => {
    const c = new THREE.Color(hex); // linear; colorspace_fragment turns it back into the picked sRGB color
    return new THREE.Vector3(c.r, c.g, c.b);
  };
  const pal = g.palette.slice(0, MAX_COLORS);
  const palette = Array.from({ length: MAX_COLORS }, (_, i) => lin(pal[Math.min(i, pal.length - 1)]));
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 }, // Animation → Pattern (tickMaterials)
      uHyRound: { value: round ? 1 : 0 },
      uHySeed: { value: g.seed },
      uHyFps: { value: g.fps },
      uHySource: { value: SOURCE_ID[g.source] },
      uHyMix: { value: g.source === "scene" ? 0 : g.mix },
      uHyGenScale: { value: g.genScale },
      uHyWarp: { value: g.warp },
      uHyWarpScale: { value: g.warpScale },
      uHyFlow: { value: g.flow },
      uHyRepX: { value: g.repeatX },
      uHyRepY: { value: g.repeatY },
      uHyCols: { value: g.cols },
      uHyRows: { value: g.rows },
      uHyBlocks: { value: g.blocks },
      uHyShift: { value: g.shift },
      uHyDrag: { value: g.drag },
      uHyCellsX: { value: g.cellsX },
      uHyCellsY: { value: g.cellsY },
      uHySteps: { value: g.steps },
      uHyStepAmt: { value: g.step },
      uHyBlock: { value: g.blockPx / 512 }, // block size as a fraction of the part
      uHyBlocky: { value: g.blocky },
      uHyPal: { value: palette },
      uHyPalN: { value: Math.max(1, pal.length) },
      uHyLevels: { value: g.levels },
      uHyContrast: { value: g.contrast },
      uHyOffset: { value: g.offset },
      uHyInvert: { value: g.invert ? 1 : 0 },
      uHyDither: { value: g.dither },
      uHyStripes: { value: g.stripes },
      uHyStripeW: { value: g.stripeWidth },
      uHyStripeFrom: { value: g.stripeFrom },
      uHyStripeColor: { value: lin(g.stripeColor) },
      uHyGrain: { value: g.grain },
    },
  });
}

/**
 * Looks for the material: the owner's mint / indigo texture first, then the six reference palettes on the same
 * surface structure (rows that slide, pixel edges) with each reference's stripes / drag / bands.
 */
export const HYDRA_PRESETS: { name: string; spec: GlitchFxSpec }[] = [
  { name: "Mint indigo 薄荷靛紫", spec: HYDRA_MATERIAL_DEFAULT },
  ...GLITCH_FX_PRESETS.slice(1).map(({ name, spec: p }) => ({
    name,
    spec: {
      ...HYDRA_MATERIAL_DEFAULT,
      palette: p.palette, levels: p.levels, invert: p.invert, dither: p.dither, grain: p.grain,
      stripes: p.stripes, stripeFrom: p.stripeFrom, stripeColor: p.stripeColor,
      cols: p.cols, drag: p.drag, cellsX: p.cellsX, cellsY: p.cellsY, steps: p.steps, step: p.step,
    },
  })),
];
