// Glitch 故障画面 screen effect: a fixed Hydra-style chain (docs/GLITCH_RESEARCH.md, the owner's Hydra references),
// written from scratch in our own GLSL. One pass, in this order:
//   coordinates: warp (modulate) → repeat → cut into rectangles, shift some → thin bands step sideways (modulateScrollX)
//                → drag: some rows pixelated into wide flat cells (pixelate) → macroblocks (modulatePixelate)
//   source:      the 3D picture's brightness and/or a generated noise / osc / voronoi, read at those coordinates
//   color:       contrast → dither → posterize → palette (flat colors) → 1 px stripes → grain
//   feedback:    mixed with the last output, shifted sideways (Hydra src(o0)) → trails
// Random layouts change in steps (fps) so it jumps like a broken video instead of shimmering.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import { GLITCH_FX_DEFAULT, type GlitchFxSpec } from "../plant/spec";
import { PATTERN } from "./glsl";

const MAX_COLORS = 6;
const SOURCE_ID = { scene: 0, noise: 1, osc: 2, voronoi: 3 } as const;

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAGMENT = /* glsl */ `
uniform sampler2D tScene, tPrev;
uniform vec2 uRes;          // output size in device pixels
uniform float uDpr, uTime, uStep, uSeed;
uniform int uSource;
uniform float uMix, uGenScale, uWarp, uWarpScale, uFlow;
uniform float uRepX, uRepY, uCols, uRows, uBlocks, uShift;
uniform float uDrag, uCellsX, uCellsY, uSteps, uStepAmt;
uniform float uBlockPx, uBlocky;
uniform vec3 uPal[${MAX_COLORS}];
uniform int uPalN;
uniform float uLevels, uContrast, uOffset, uInvert, uDither;
uniform float uStripes, uStripeW, uStripeFrom, uGrain;
uniform vec3 uStripeColor;
uniform float uFeedback, uDrift;
varying vec2 vUv;
${PATTERN}

float rnd(vec2 p) { return hash21(p + vec2(uSeed * 17.31, uStep * 3.17 + uSeed)); }

float bayer4(vec2 p) {
  ivec2 q = ivec2(mod(p, 4.0));
  int i = q.x + q.y * 4;
  int m[16] = int[](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(m[i]) + 0.5) / 16.0;
}

float sceneValue(vec2 uv) {
  vec3 c = texture2D(tScene, fract(uv)).rgb;
  return pow(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 1.0 / 2.2);
}

float genValue(vec2 uv) {
  vec2 p = uv * uGenScale;
  float t = uTime * uFlow;
  if (uSource == 2) return 0.5 + 0.5 * sin(6.2831853 * (p.x + t * 0.5));             // osc: bands
  if (uSource == 3) { vec2 c = sfCells(vec3(p, t * 0.3)); return clamp(c.x, 0.0, 1.0); } // voronoi: cells
  return sfFbm(vec3(p, t * 0.5));                                                       // noise
}

void main() {
  vec2 px = gl_FragCoord.xy / uDpr;          // CSS pixels: stripes / blocks look the same on any screen
  vec2 uv = vUv;

  // Warp (Hydra modulate): bend the coordinates by noise.
  if (uWarp > 0.0) {
    float t = uTime * uFlow * 0.5;
    uv += (vec2(noise3(vec3(uv * uWarpScale, t)), noise3(vec3(uv * uWarpScale + 7.3, t))) - 0.5) * uWarp * 0.5;
  }
  // Repeat (Hydra repeat): tiles.
  uv = fract(uv * vec2(uRepX, uRepY));

  // Cut into rectangles (uneven rows); some rectangles show the picture from somewhere else.
  float row = floor((vUv.y + (rnd(vec2(floor(vUv.y * uRows), 9.0)) - 0.5) * 0.6 / uRows) * uRows);
  float col = floor(vUv.x * uCols);
  vec2 cell = vec2(col, row);
  if (rnd(cell) < uBlocks) uv += (vec2(rnd(cell + 1.7), rnd(cell + 4.1)) - 0.5) * 2.0 * uShift;

  // Thin bands step sideways (Hydra modulateScrollX with a pixelated control).
  float band = floor(vUv.y * uSteps);
  if (rnd(vec2(band, 21.0)) < 0.5) uv.x += (rnd(vec2(band, 33.0)) - 0.5) * 2.0 * uStepAmt;

  // Drag (Hydra pixelate): in some rows, snap to wide flat cells → long horizontal bars.
  if (rnd(vec2(row, 57.0)) < uDrag) {
    vec2 cells = vec2(uCellsX, uCellsY);
    uv = (floor(uv * cells) + 0.5) / cells;
  }

  // Macroblocks (Hydra modulatePixelate): some square tiles flattened to one value.
  if (uBlocky > 0.0) {
    vec2 tile = floor(px / uBlockPx);
    if (rnd(tile + 0.5) < uBlocky) {
      vec2 b = uBlockPx * uDpr / uRes;
      uv = (floor(uv / b) + 0.5) * b;
    }
  }

  // Source.
  float v = mix(sceneValue(uv), genValue(uv), uMix);

  // Color: contrast → invert → dither → posterize → palette.
  v = clamp((v - 0.5) * uContrast + 0.5 + uOffset, 0.0, 1.0);
  if (uInvert > 0.5) v = 1.0 - v;
  v += (bayer4(px) - 0.5) * uDither / uLevels;
  float level = clamp(floor(v * uLevels), 0.0, uLevels - 1.0);
  float t = uLevels > 1.0 ? level / (uLevels - 1.0) : 0.0;
  int idx = int(floor(t * float(uPalN - 1) + 0.5));
  vec3 colr = uPal[0];
  for (int i = 1; i < ${MAX_COLORS}; i++) if (i == idx) colr = uPal[i];

  // 1 px-style vertical lines, only on the higher levels.
  if (uStripes > 0.0 && level >= uStripeFrom) {
    float s = step(0.5, fract(px.x / (2.0 * uStripeW)));
    colr = mix(colr, uStripeColor, s * uStripes);
  }
  // Grain.
  colr += (hash21(px + fract(uTime) * 91.0) - 0.5) * uGrain * 0.2;

  // Feedback trails: keep part of the last frame, slid sideways.
  if (uFeedback > 0.0) {
    vec3 prev = texture2D(tPrev, vUv - vec2(uDrift * 0.004, 0.0)).rgb;
    colr = mix(colr, prev, uFeedback);
  }
  gl_FragColor = vec4(clamp(colr, 0.0, 1.0), 1.0); // already sRGB: palette colors are given in sRGB
}`;

const COPY = /* glsl */ `
uniform sampler2D tDiffuse; varying vec2 vUv;
void main() { gl_FragColor = texture2D(tDiffuse, vUv); }`;

/** Effect-composer pass: runs the chain into its own target (kept for feedback), then copies it out. */
export class GlitchFxPass extends Pass {
  material: THREE.ShaderMaterial;
  private copy: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  private a: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget;

  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        tScene: { value: null }, tPrev: { value: null },
        uRes: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uTime: { value: 0 }, uStep: { value: 0 }, uSeed: { value: 1 },
        uSource: { value: 1 }, uMix: { value: 0 }, uGenScale: { value: 4 }, uWarp: { value: 0 }, uWarpScale: { value: 3 }, uFlow: { value: 0 },
        uRepX: { value: 1 }, uRepY: { value: 1 }, uCols: { value: 1 }, uRows: { value: 1 }, uBlocks: { value: 0 }, uShift: { value: 0 },
        uDrag: { value: 0 }, uCellsX: { value: 1 }, uCellsY: { value: 1 }, uSteps: { value: 1 }, uStepAmt: { value: 0 },
        uBlockPx: { value: 16 }, uBlocky: { value: 0 },
        uPal: { value: Array.from({ length: MAX_COLORS }, () => new THREE.Vector3()) }, uPalN: { value: 2 },
        uLevels: { value: 3 }, uContrast: { value: 1 }, uOffset: { value: 0 }, uInvert: { value: 0 }, uDither: { value: 0 },
        uStripes: { value: 0 }, uStripeW: { value: 1 }, uStripeFrom: { value: 1 }, uStripeColor: { value: new THREE.Vector3(1, 1, 1) }, uGrain: { value: 0 },
        uFeedback: { value: 0 }, uDrift: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: COPY, uniforms: { tDiffuse: { value: null } }, depthTest: false, depthWrite: false });
    this.quad = new FullScreenQuad(this.material);
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.a = new THREE.WebGLRenderTarget(1, 1, opts);
    this.b = new THREE.WebGLRenderTarget(1, 1, opts);
  }

  setSize(width: number, height: number) {
    this.a.setSize(width, height);
    this.b.setSize(width, height);
    this.material.uniforms.uRes.value.set(width, height);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const u = this.material.uniforms;
    u.tScene.value = readBuffer.texture;
    u.tPrev.value = this.b.texture;
    this.quad.material = this.material;
    renderer.setRenderTarget(this.a);
    this.quad.render(renderer);
    this.copy.uniforms.tDiffuse.value = this.a.texture;
    this.quad.material = this.copy;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    [this.a, this.b] = [this.b, this.a]; // this frame becomes "last frame"
  }

  dispose() {
    this.material.dispose();
    this.copy.dispose();
    this.quad.dispose();
    this.a.dispose();
    this.b.dispose();
  }

  /** Settings → uniforms (call when they change). */
  apply(g: GlitchFxSpec, dpr: number) {
    const u = this.material.uniforms;
    const srgb = (hex: string, out: THREE.Vector3) => {
      const c = new THREE.Color();
      c.setStyle(hex, THREE.SRGBColorSpace);
      const v = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      out.set(v.r, v.g, v.b);
    };
    u.uDpr.value = dpr;
    u.uSeed.value = g.seed;
    u.uSource.value = SOURCE_ID[g.source];
    u.uMix.value = g.source === "scene" ? 0 : g.mix;
    u.uGenScale.value = g.genScale;
    u.uWarp.value = g.warp;
    u.uWarpScale.value = g.warpScale;
    u.uFlow.value = g.flow;
    u.uRepX.value = g.repeatX;
    u.uRepY.value = g.repeatY;
    u.uCols.value = g.cols;
    u.uRows.value = g.rows;
    u.uBlocks.value = g.blocks;
    u.uShift.value = g.shift;
    u.uDrag.value = g.drag;
    u.uCellsX.value = g.cellsX;
    u.uCellsY.value = g.cellsY;
    u.uSteps.value = g.steps;
    u.uStepAmt.value = g.step;
    u.uBlockPx.value = g.blockPx;
    u.uBlocky.value = g.blocky;
    const pal = g.palette.slice(0, MAX_COLORS);
    pal.forEach((hex, i) => srgb(hex, u.uPal.value[i]));
    u.uPalN.value = Math.max(1, pal.length);
    u.uLevels.value = g.levels;
    u.uContrast.value = g.contrast;
    u.uOffset.value = g.offset;
    u.uInvert.value = g.invert ? 1 : 0;
    u.uDither.value = g.dither;
    u.uStripes.value = g.stripes;
    u.uStripeW.value = g.stripeWidth;
    u.uStripeFrom.value = g.stripeFrom;
    srgb(g.stripeColor, u.uStripeColor.value);
    u.uGrain.value = g.grain;
    u.uFeedback.value = g.feedback;
    u.uDrift.value = g.drift;
    this.fps = g.fps;
  }

  private fps = 10;

  /** Every frame: time, and the stepped time that re-rolls cuts / blocks. */
  tick(seconds: number) {
    const u = this.material.uniforms;
    u.uTime.value = seconds % 1000;
    u.uStep.value = this.fps > 0 ? Math.floor(seconds * this.fps) % 10000 : 0;
  }
}

const P = (patch: Partial<GlitchFxSpec>): GlitchFxSpec => ({ ...GLITCH_FX_DEFAULT, ...patch });

/** One-click looks after the owner's six Hydra references (by eye; numbers are a starting point). */
export const GLITCH_FX_PRESETS: { name: string; spec: GlitchFxSpec }[] = [
  { name: "Indigo mint 靛紫薄荷", spec: P({}) },
  {
    name: "Olive slate 橄榄石板",
    spec: P({ palette: ["#5f6680", "#8a8c74", "#e8ec88", "#f4f4f4", "#2f5fe0"], levels: 5, invert: false, warp: 0.35, cols: 1, rows: 2, blocks: 0.8, shift: 0.12, drag: 0.15, cellsX: 200, cellsY: 120, steps: 4, step: 0.05, blocky: 0.05, stripes: 0.5, stripeFrom: 0, stripeColor: "#9aa0b4", dither: 0.4 }),
  },
  {
    name: "Lilac green 淡紫绿",
    spec: P({ palette: ["#e0e0e0", "#6fe0d0", "#22d466", "#e8b4f8"], levels: 4, invert: false, cols: 1, rows: 3, blocks: 0.3, drag: 0.2, cellsX: 120, cellsY: 120, steps: 8, step: 0.04, blockPx: 16, blocky: 0.5, stripes: 0.5, stripeFrom: 0, stripeColor: "#9a9a9a", grain: 0.3 }),
  },
  {
    name: "Hot pink 亮粉",
    spec: P({ palette: ["#4a2a5a", "#ff3d8a", "#ffd0e4"], levels: 3, invert: false, repeatX: 2, repeatY: 2, cols: 4, rows: 2, blocks: 0.9, shift: 0.2, drag: 0.5, cellsX: 40, cellsY: 160, steps: 30, step: 0.1, blockPx: 24, blocky: 0.4, stripes: 0.25, stripeFrom: 1, stripeColor: "#ffffff", grain: 0.1 }),
  },
  {
    name: "Cyan white 青白",
    spec: P({ palette: ["#ffffff", "#66e0ff"], levels: 2, invert: true, contrast: 1.1, offset: -0.1, cols: 1, rows: 1, blocks: 0, drag: 0, steps: 24, step: 0.03, blocky: 0, dither: 0.9, stripes: 0, grain: 0.05 }),
  },
  {
    name: "Grey blue 灰蓝",
    spec: P({ palette: ["#5a5a5a", "#6aa0f0", "#e4e4e4"], levels: 3, invert: false, cols: 2, rows: 4, blocks: 0.7, shift: 0.1, drag: 0.7, cellsX: 6, cellsY: 180, steps: 10, step: 0.08, stripes: 0.5, stripeFrom: 0, stripeColor: "#bcbcbc", grain: 0.35, feedback: 0.4, drift: 0.5 }),
  },
];
