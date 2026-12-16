// Paint simulation on the GPU, after the wet / dry film model of a painting game (see docs/DECISIONS.md 2026-12-15
// "Painted plant"): the paint lives in two half-float textures, WET (rgb = colour x film um, a = film um) and DRY
// (rgb = colour seen over a neutral 0.5 grey ground, a = film um). Each frame: brushes draw this frame's deposit, then
// one step lands it on the wet film, lets thick wet paint run, and dries some wet film into the dry stack.
// The texture is an atlas of tiles x tiles squares; every copy of a plant part reads one square with its own UVs
// (paintSurface.ts), so leaves of one plant are painted differently. Tile edges are walls: paint never crosses them.
import * as THREE from "three";
import type { PaintSettings } from "./paintStore";

/** What the brushes and the film need (the #paint page's settings, and a plant's Paint: plant/spec.ts PaintFilmSpec). */
export type BrushSettings = Pick<PaintSettings, "brushes" | "speed" | "size" | "length" | "thickness" | "curve" | "bristles" | "colourMode" | "palette" | "valueJitter" | "hueJitter" | "dry" | "runs" | "runDir">;
/** Seeded random numbers 0 – 1 (mulberry32). */
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const MAX_SEGS = 32; // brushes drawn per frame (uniform arrays in the deposit shader)
const TEXEL_UM_AT_128 = 400; // one texel of a 128-texel tile is about 0.4 mm: a tile is a 5 cm surface

const VERT = /* glsl */ `
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// This frame's brush passes, summed: (colour x um, um). Segments have no round caps, so a brush's consecutive
// segments meet without laying the joint twice.
const DEPOSIT = /* glsl */ `
precision highp float;
precision highp int;
uniform int uCount;
uniform vec4 uSegA[${MAX_SEGS}]; // a.xy, b.xy in texels
uniform vec4 uSegB[${MAX_SEGS}]; // radius (texels), film um, tile index, seed
uniform vec4 uSegC[${MAX_SEGS}]; // linear colour, bristles
uniform float uTileTexels;
uniform float uTiles;
layout(location = 0) out vec4 outDep;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  vec2 p = gl_FragCoord.xy;
  float tile = floor(p.x / uTileTexels) + floor(p.y / uTileTexels) * uTiles;
  vec4 acc = vec4(0.0);
  for (int i = 0; i < ${MAX_SEGS}; i++) {
    if (i >= uCount) break;
    if (abs(uSegB[i].z - tile) > 0.5) continue;
    vec2 a = uSegA[i].xy, ab = uSegA[i].zw - a;
    float len2 = dot(ab, ab);
    if (len2 < 1e-6) continue;
    float t = dot(p - a, ab) / len2;
    if (t < 0.0 || t >= 1.0) continue;
    vec2 dir = ab * inversesqrt(len2);
    float across = dot(p - a, vec2(-dir.y, dir.x)) / uSegB[i].x; // -1..1 over the stroke's width
    if (abs(across) >= 1.0) continue;
    float edge = 1.0 - smoothstep(0.55, 1.0, abs(across));
    // bristles: streaks that run along the stroke (a 1D noise across it)
    float bristle = mix(1.0, 0.3 + 1.4 * n1(across * 9.0 + uSegB[i].w * 31.0), uSegC[i].w);
    float um = uSegB[i].y * edge * bristle;
    acc += vec4(uSegC[i].rgb * um, um);
  }
  outDep = acc;
}
`;

// One step of the film. Ported in spirit from the painting game's paint_model: land, run (Bingham thin film: only
// the film above a yield thickness flows, as its cube), dry. Changes go through dither_add so that changes smaller
// than one half-float step still count on average (drying is ~0.07 um a frame on 50 um of paint).
const STEP = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uWet;
uniform sampler2D uDry;
uniform sampler2D uDep;
uniform int uFrame;
uniform int uClear;
uniform float uDt;
uniform float uDryRate;   // um / s
uniform float uMobility;  // 0 = no runs
uniform float uRunDir;    // +1 runs to +V (toward the tip), -1 toward the base
uniform float uTexelUm;
uniform float uTileTexels;
layout(location = 0) out vec4 outWet;
layout(location = 1) out vec4 outDry;

const float HIDE_UM = 18.0;
const float YIELD_UM = 90.0;
const float POOL_UM = 1500.0;
const float G = 9.81;

uint pcg(uint v) {
  uint s = v * 747796405u + 2891336453u;
  uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u;
  return (w >> 22u) ^ w;
}
float noise(ivec2 t, int frame, int salt) {
  uint h = pcg(uint(t.x) ^ pcg(uint(t.y) ^ pcg(uint(frame) ^ pcg(uint(salt)))));
  return float(h >> 8u) / 16777216.0;
}
float hideAlpha(float um) { return 1.0 - exp(-max(um, 0.0) / HIDE_UM); }
vec3 wetColour(vec4 w) { return w.a > 1e-6 ? w.rgb / w.a : vec3(0.5); }
float ditherAdd(float x, float dx, float n) {
  if (dx == 0.0) return x;
  float r = x + dx;
  float st = exp2(floor(log2(max(abs(r), 6.1e-5))) - 10.0);
  float lo = floor(r / st) * st;
  return lo + st * float(n < (r - lo) / st);
}
vec4 ditherAdd4(vec4 x, vec4 dx, float n) {
  return vec4(ditherAdd(x.r, dx.r, n), ditherAdd(x.g, dx.g, n), ditherAdd(x.b, dx.b, n), ditherAdd(x.a, dx.a, n));
}
ivec2 tileOf(ivec2 t) { return ivec2(floor(vec2(t) / uTileTexels)); }
bool inside(ivec2 t, ivec2 home) {
  ivec2 sz = textureSize(uWet, 0);
  return t.x >= 0 && t.y >= 0 && t.x < sz.x && t.y < sz.y && tileOf(t) == home;
}
// last frame's wet film + this frame's deposit (volume adds; colour mixes by volume)
vec4 landed(ivec2 t) {
  return ditherAdd4(texelFetch(uWet, t, 0), texelFetch(uDep, t, 0), noise(t, uFrame, 0));
}
// film that leaves a donor this frame toward its downstream neighbour, if that one has room
float flow(vec4 donor, ivec2 donorT, float receiverUm) {
  float yieldUm = YIELD_UM * (1.0 + 0.3 * (noise(donorT, 0, 1) - 0.5)); // a fixed weave: runs take the same path
  float m = max(donor.a - yieldUm, 0.0);
  if (m <= 0.0) return 0.0;
  float out_ = min(uMobility * G * m * m * m * uDt / uTexelUm, 0.5 * m);
  return out_ * clamp((POOL_UM - receiverUm) / (0.1 * POOL_UM), 0.0, 1.0);
}
void main() {
  ivec2 t = ivec2(gl_FragCoord.xy);
  if (uClear == 1) { outWet = vec4(0.0); outDry = vec4(0.5, 0.5, 0.5, 0.0); return; }
  vec4 w = landed(t);
  vec4 d = texelFetch(uDry, t, 0);
  vec4 change = vec4(0.0);
  if (uMobility > 0.0) {
    ivec2 home = tileOf(t);
    ivec2 s = ivec2(0, int(uRunDir));
    if (inside(t + s, home)) {
      float o = flow(w, t, landed(t + s).a);
      change -= vec4(wetColour(w) * o, o);
    }
    if (inside(t - s, home)) {
      vec4 up = landed(t - s);
      float i = flow(up, t - s, w.a);
      change += vec4(wetColour(up) * i, i);
    }
  }
  vec4 ran = w + change;
  float dt = min(max(ran.a, 0.0), uDryRate * uDt);
  vec3 c = wetColour(ran);
  if (dt > 0.0 && dt >= ran.a) outWet = vec4(0.0); // dried out: exactly nothing wet is left
  else outWet = max(ditherAdd4(w, change - vec4(c * dt, dt), noise(t, uFrame, 2)), vec4(0.0));
  if (dt > 0.0) d = ditherAdd4(d, vec4(mix(d.rgb, c, hideAlpha(dt)) - d.rgb, dt), noise(t, uFrame, 3));
  outDry = d;
}
`;

interface Brush {
  tile: number;
  x: number; // position in the tile, 0..1
  y: number;
  angle: number;
  turn: number; // radians per surface width
  left: number; // length still to go, surface widths
  total: number;
  colour: THREE.Color;
  seed: number;
}

/** The uniforms every painted material reads (shared objects: setting .value reaches all of them). */
export interface PaintLookUniforms {
  uPaintWet: { value: THREE.Texture | null };
  uPaintDry: { value: THREE.Texture | null };
  uPaintTiles: { value: number };
  uPaintTileTexels: { value: number };
  uPaintAmount: { value: number };
  uPaintRelief: { value: number };
  uPaintWetRough: { value: number };
  uPaintDryRough: { value: number };
  uPaintPalette: { value: number };
  uPaintColor: { value: number };
}

export class PaintSim {
  readonly look: PaintLookUniforms;
  private tiles: number;
  private states: THREE.WebGLRenderTarget[];
  private dep: THREE.WebGLRenderTarget;
  private cur = 0;
  private frame = 0;
  private brushes: Brush[] = [];
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private depMat: THREE.RawShaderMaterial;
  private stepMat: THREE.RawShaderMaterial;
  private needsClear = true;
  private size: number;
  private rnd: () => number;

  /** `size`: atlas texels per side (the #paint page 1024; plants 512, 128 a tile). `seed`: the same strokes every time. */
  constructor(tiles: number, size = 1024, seed?: number) {
    this.tiles = tiles;
    this.size = size;
    this.rnd = seed === undefined ? Math.random : mulberry(seed);
    const SIZE = size;
    const opts = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.states = [0, 1].map(() => {
      const rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { ...opts, count: 2 });
      // the plant samples the state with linear filtering (smooth edges); the step reads exact texels (texelFetch)
      for (const tx of rt.textures) tx.minFilter = tx.magFilter = THREE.LinearFilter;
      return rt;
    });
    this.dep = new THREE.WebGLRenderTarget(SIZE, SIZE, opts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); // one big triangle
    const seg = () => Array.from({ length: MAX_SEGS }, () => new THREE.Vector4());
    this.depMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: DEPOSIT, depthTest: false, depthWrite: false,
      uniforms: { uCount: { value: 0 }, uSegA: { value: seg() }, uSegB: { value: seg() }, uSegC: { value: seg() }, uTileTexels: { value: SIZE / tiles }, uTiles: { value: tiles } },
    });
    this.stepMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: STEP, depthTest: false, depthWrite: false,
      uniforms: {
        uWet: { value: null }, uDry: { value: null }, uDep: { value: this.dep.texture }, uFrame: { value: 0 }, uClear: { value: 0 },
        uDt: { value: 1 / 60 }, uDryRate: { value: 4 }, uMobility: { value: 3.3e-3 }, uRunDir: { value: 1 },
        uTexelUm: { value: (TEXEL_UM_AT_128 * 128) / (SIZE / tiles) }, uTileTexels: { value: SIZE / tiles },
      },
    });
    this.quad = new THREE.Mesh(geo, this.depMat);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.look = {
      uPaintWet: { value: this.states[0].textures[0] },
      uPaintDry: { value: this.states[0].textures[1] },
      uPaintTiles: { value: tiles },
      uPaintTileTexels: { value: SIZE / tiles },
      uPaintAmount: { value: 1 },
      uPaintRelief: { value: 1 },
      uPaintWetRough: { value: 0.08 },
      uPaintDryRough: { value: 0.75 },
      uPaintPalette: { value: 0 },
      uPaintColor: { value: 1 },
    };
  }

  /** A clean surface; with `seed`, the same strokes as a new simulation of that seed. */
  clear(seed?: number) {
    this.needsClear = true;
    if (seed !== undefined) this.rnd = mulberry(seed);
  }

  /** Look settings: cheap, every frame. */
  setLook(s: PaintSettings) {
    const l = this.look;
    l.uPaintAmount.value = s.amount;
    l.uPaintRelief.value = s.relief;
    l.uPaintWetRough.value = s.wetGloss;
    l.uPaintDryRough.value = s.dryRough;
    l.uPaintPalette.value = s.colourMode === "palette" ? 1 : 0;
  }

  /** One frame: move the brushes (when painting), draw their deposit, step the film. */
  step(gl: THREE.WebGLRenderer, dt: number, s: BrushSettings, painting: boolean) {
    const prevTarget = gl.getRenderTarget();
    if (this.needsClear) {
      this.needsClear = false;
      this.brushes = [];
      this.stepMat.uniforms.uClear.value = 1;
      for (const rt of this.states) this.pass(gl, this.stepMat, rt);
      this.stepMat.uniforms.uClear.value = 0;
    }
    this.moveBrushes(dt, s, painting);
    this.pass(gl, this.depMat, this.dep);
    const u = this.stepMat.uniforms;
    const from = this.states[this.cur], to = this.states[1 - this.cur];
    u.uWet.value = from.textures[0];
    u.uDry.value = from.textures[1];
    u.uFrame.value = this.frame++;
    u.uDt.value = dt;
    u.uDryRate.value = s.dry;
    u.uMobility.value = 3.3e-3 * s.runs;
    u.uRunDir.value = s.runDir === "tip" ? 1 : -1;
    this.pass(gl, this.stepMat, to);
    this.cur = 1 - this.cur;
    this.look.uPaintWet.value = to.textures[0];
    this.look.uPaintDry.value = to.textures[1];
    gl.setRenderTarget(prevTarget);
  }

  private pass(gl: THREE.WebGLRenderer, mat: THREE.Material, target: THREE.WebGLRenderTarget) {
    this.quad.material = mat;
    gl.setRenderTarget(target);
    gl.render(this.scene, this.cam);
  }

  private newBrush(s: BrushSettings): Brush {
    const n = this.tiles * this.tiles, rnd = this.rnd;
    const colour = new THREE.Color();
    if (s.colourMode === "palette") {
      colour.set(s.palette[Math.floor(rnd() * s.palette.length)]);
      colour.multiplyScalar(1 + s.valueJitter * (rnd() * 2 - 1) * 0.6);
    } else {
      // a shade of the surface's own colour: 0.5 grey is "as it is" (paintSurface.ts multiplies by 2 x this)
      const v = 0.5 * (1 + s.valueJitter * (rnd() * 2 - 1));
      const tint = new THREE.Color().setHSL(rnd(), 1, 0.5);
      colour.setRGB(v, v, v).lerp(tint.multiplyScalar(v / Math.max(0.01, (tint.r + tint.g + tint.b) / 3)), s.hueJitter);
    }
    const total = s.length * (0.6 + 0.8 * rnd());
    return {
      tile: Math.floor(rnd() * n),
      x: 0.1 + 0.8 * rnd(),
      y: 0.1 + 0.8 * rnd(),
      angle: rnd() * Math.PI * 2,
      turn: (rnd() * 2 - 1) * s.curve * 6,
      left: total,
      total,
      colour,
      seed: rnd() * 100,
    };
  }

  private moveBrushes(dt: number, s: BrushSettings, painting: boolean) {
    const u = this.depMat.uniforms;
    const A = u.uSegA.value as THREE.Vector4[], B = u.uSegB.value as THREE.Vector4[], C = u.uSegC.value as THREE.Vector4[];
    let n = 0;
    if (painting) {
      const want = Math.min(MAX_SEGS, Math.max(1, Math.round(s.brushes)));
      while (this.brushes.length < want) this.brushes.push(this.newBrush(s));
      this.brushes.length = want;
      const tt = this.size / this.tiles;
      for (let i = 0; i < this.brushes.length; i++) {
        let b = this.brushes[i];
        if (b.left <= 0) b = this.brushes[i] = this.newBrush(s);
        const step = Math.min(b.left, s.speed * dt);
        b.angle += b.turn * step;
        const x0 = b.x, y0 = b.y;
        b.x += Math.cos(b.angle) * step;
        b.y += Math.sin(b.angle) * step;
        b.left -= step;
        // strokes stay inside their tile: reaching an edge ends the stroke
        if (b.x < 0.03 || b.x > 0.97 || b.y < 0.03 || b.y > 0.97) { b.left = 0; continue; }
        // the brush lays more at the start of a stroke and runs dry toward its end
        const load = Math.pow(b.left / b.total, 0.6) * 0.9 + 0.1;
        const tx = (b.tile % this.tiles) * tt, ty = Math.floor(b.tile / this.tiles) * tt;
        A[n].set(tx + x0 * tt, ty + y0 * tt, tx + b.x * tt, ty + b.y * tt);
        B[n].set(Math.max(1.5, s.size * tt * 0.5), s.thickness * load, b.tile, b.seed);
        C[n].set(b.colour.r, b.colour.g, b.colour.b, s.bristles);
        n++;
      }
    }
    u.uCount.value = n;
  }

  dispose() {
    for (const rt of this.states) rt.dispose();
    this.dep.dispose();
    this.depMat.dispose();
    this.stepMat.dispose();
    this.quad.geometry.dispose();
  }
}
