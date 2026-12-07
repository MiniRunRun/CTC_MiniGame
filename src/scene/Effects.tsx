// Screen effects (后期效果), drawn after the 3D scene. Only mounted when effect.mode !== "none".
//
// Dream 梦境 (from the user's reference image: melted shapes, pink halos, white background, rainbow fringes):
//   1. render the scene into a texture (RenderPass)
//   2. blur it a lot (separable Gaussian, horizontal + vertical, a few rounds) → shapes melt, edges get halos
//   3. gradient map: brightness → a 5-color ramp (optionally repeated = contour rings),
//      sampled 3 times with small offsets for color fringes, plus film grain. Writes sRGB straight to the screen.
// The other styles are one pass (StyleShader) after the RenderPass, picked by `mode`:
//   halftone 网点   CMYK dots on rotated grids, multiplied onto paper
//   dither 抖动     Bayer 8×8 ordered dither between the 5 ramp colors (by brightness)
//   painterly 绘画  Kuwahara filter (4 quadrants, keep the calmest mean) → flat brush patches, plus paper grain
//   ink 水墨        Sobel edges drawn in the ink color over posterized color washed onto paper
//   pixel 像素      big square pixels, each channel cut to `levels` steps
//   ps1             ~240-line picture, 15-bit color with a 4×4 dither (vertex snap is on the materials, animation.ts)
// Uses three.js' own EffectComposer; no extra library.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { usePlant } from "../state/store";
import { HASH, PINGPONG, rampN } from "./glsl";

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** 9-tap Gaussian along `dir` (in UV units per tap). */
const BlurShader = {
  uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;
void main() {
  float w[5] = float[](0.2270, 0.1945, 0.1216, 0.0541, 0.0162);
  vec4 c = texture2D(tDiffuse, vUv) * w[0];
  for (int i = 1; i < 5; i++) {
    c += texture2D(tDiffuse, vUv + dir * float(i)) * w[i];
    c += texture2D(tDiffuse, vUv - dir * float(i)) * w[i];
  }
  gl_FragColor = c;
}`,
};

const RampShader = {
  uniforms: {
    tDiffuse: { value: null },
    ramp: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
    contrast: { value: 1 },
    offset: { value: 0 },
    repeat: { value: 1 },
    aberration: { value: 0 },
    grain: { value: 0 },
    time: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec3 ramp[5];
uniform float contrast, offset, repeat, aberration, grain, time;
varying vec2 vUv;
${HASH}
${PINGPONG}
${rampN("ramp", "5.0")}

// Brightness (perceptual, 0–1) → position on the ramp.
float level(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb;
  float l = pow(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 1.0 / 2.2);
  l = clamp((l - 0.5) * contrast + 0.5 + offset, 0.0, 1.0);
  return pingpong(l, repeat); // repeat as 0→1→0… so neighbouring rings blend instead of jumping
}

void main() {
  // Colour fringes: red and blue read the image slightly shifted away from the centre.
  vec2 d = (vUv - 0.5) * aberration * 0.025;
  vec3 col = vec3(rampColor(level(vUv + d)).r, rampColor(level(vUv)).g, rampColor(level(vUv - d)).b);
  col += (hash21(vUv * 1000.0 + time) - 0.5) * grain * 0.15;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0); // already sRGB: the ramp colours are given in sRGB
}`,
};

const STYLE_MODE = { halftone: 1, dither: 2, painterly: 3, ink: 4, pixel: 5, ps1: 6 } as const;

const StyleShader = {
  uniforms: {
    tDiffuse: { value: null },
    mode: { value: 1 },
    res: { value: new THREE.Vector2(1, 1) }, // drawing buffer, device px
    size: { value: 6 }, // device px
    levels: { value: 6 },
    paper: { value: new THREE.Vector3(1, 1, 1) },
    ink: { value: new THREE.Vector3() },
    ramp: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) },
    grain: { value: 0 },
    time: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform int mode; uniform vec2 res; uniform float size, levels, grain, time;
uniform vec3 paper, ink, ramp[5];
varying vec2 vUv;
${HASH}

// The scene comes in linear; everything here works in sRGB and writes sRGB straight to the screen.
vec3 srgb(vec2 uv) { return pow(clamp(texture2D(tDiffuse, uv).rgb, 0.0, 1.0), vec3(1.0 / 2.2)); }
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

float bayer8(vec2 p) {
  ivec2 q = ivec2(mod(p, 8.0));
  int m[64] = int[](0,32,8,40,2,34,10,42, 48,16,56,24,50,18,58,26, 12,44,4,36,14,46,6,38, 60,28,52,20,62,30,54,22,
                    3,35,11,43,1,33,9,41, 51,19,59,27,49,17,57,25, 15,47,7,39,13,45,5,37, 63,31,55,23,61,29,53,21);
  return (float(m[q.y * 8 + q.x]) + 0.5) / 64.0;
}

// --- halftone: coverage of one ink channel on a grid rotated by angle a ---
vec4 cmyk(vec3 c) {
  float k = 1.0 - max(max(c.r, c.g), c.b);
  vec3 cmy = (1.0 - c - k) / max(1.0 - k, 1e-3);
  return vec4(cmy, k);
}
float dotAt(vec2 px, float a, int ch) {
  mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 p = r * px;
  vec2 cell = (floor(p / size) + 0.5) * size;
  vec2 uv = (transpose(r) * cell) / res;
  float v = cmyk(srgb(uv))[ch];
  float rad = sqrt(clamp(v, 0.0, 1.0)) * size * 0.62;
  return 1.0 - smoothstep(rad - 0.8, rad + 0.8, length(p - cell));
}
vec3 halftone(vec2 px) {
  float c = dotAt(px, 0.2618, 0), m = dotAt(px, 1.309, 1), y = dotAt(px, 0.0, 2), k = dotAt(px, 0.7854, 3);
  vec3 col = paper;
  col *= mix(vec3(1.0), vec3(0.0, 0.68, 0.94), c);
  col *= mix(vec3(1.0), vec3(0.93, 0.0, 0.55), m);
  col *= mix(vec3(1.0), vec3(1.0, 0.93, 0.0), y);
  col *= 1.0 - k * 0.92;
  return col;
}

// --- dither: brightness picks two neighbouring ramp colors, the Bayer threshold picks between them ---
vec3 dither(vec2 px) {
  float b = max(1.0, floor(size * 0.5));
  vec2 cell = floor(px / b);
  float t = clamp(luma(srgb((cell + 0.5) * b / res)), 0.0, 1.0) * 4.0;
  float i = min(floor(t), 3.0);
  float f = t - i;
  int lo = int(i);
  vec3 a = ramp[0], c = ramp[1];
  for (int j = 0; j < 4; j++) if (j == lo) { a = ramp[j]; c = ramp[j + 1]; }
  return f > bayer8(cell) ? c : a;
}

// --- painterly: Kuwahara, radius = size px, 4×4 taps per quadrant ---
vec3 painterly(vec2 px) {
  vec3 m[4]; vec3 s[4];
  for (int q = 0; q < 4; q++) { m[q] = vec3(0.0); s[q] = vec3(0.0); }
  float stp = size / 3.0;
  for (int j = 0; j <= 3; j++) for (int i = 0; i <= 3; i++) {
    vec2 o = vec2(float(i), float(j)) * stp;
    vec3 c0 = srgb((px + vec2(-o.x, -o.y)) / res); m[0] += c0; s[0] += c0 * c0;
    vec3 c1 = srgb((px + vec2( o.x, -o.y)) / res); m[1] += c1; s[1] += c1 * c1;
    vec3 c2 = srgb((px + vec2(-o.x,  o.y)) / res); m[2] += c2; s[2] += c2 * c2;
    vec3 c3 = srgb((px + vec2( o.x,  o.y)) / res); m[3] += c3; s[3] += c3 * c3;
  }
  vec3 best = vec3(0.0); float bestV = 1e9;
  for (int q = 0; q < 4; q++) {
    vec3 mu = m[q] / 16.0;
    vec3 var = abs(s[q] / 16.0 - mu * mu);
    float v = var.r + var.g + var.b;
    if (v < bestV) { bestV = v; best = mu; }
  }
  float paperGrain = hash21(floor(px / 2.0)) * 0.5 + hash21(floor(px / 7.0)) * 0.5;
  return mix(best, best * paper, 0.35) * (0.93 + 0.07 * paperGrain);
}

// --- ink: Sobel edges + posterized wash on paper ---
vec3 inkStyle(vec2 px) {
  float w = max(1.0, size * 0.25);
  float l[9];
  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) l[j * 3 + i] = luma(srgb((px + vec2(float(i - 1), float(j - 1)) * w) / res));
  float gx = (l[2] + 2.0 * l[5] + l[8]) - (l[0] + 2.0 * l[3] + l[6]);
  float gy = (l[6] + 2.0 * l[7] + l[8]) - (l[0] + 2.0 * l[1] + l[2]);
  float edge = smoothstep(0.12, 0.35, length(vec2(gx, gy)));
  // Wobbly wash: the fill is read slightly off, like pigment bleeding past the line.
  vec2 wob = (vec2(hash21(floor(px / 9.0)), hash21(floor(px / 9.0) + 3.1)) - 0.5) * w * 3.0;
  vec3 c = srgb((px + wob) / res);
  c = floor(c * levels + 0.5) / levels;
  vec3 wash = paper * mix(vec3(1.0), c, 0.75);
  return mix(wash, ink, edge);
}

vec3 pixel(vec2 px) {
  vec2 cell = (floor(px / size) + 0.5) * size;
  vec3 c = srgb(cell / res);
  return floor(c * (levels - 1.0) + 0.5) / (levels - 1.0);
}

vec3 ps1(vec2 px) {
  float b = max(1.0, floor(res.y / 240.0));
  vec2 cell = floor(px / b);
  vec3 c = srgb((cell + 0.5) * b / res);
  float d = (bayer8(cell * 2.0) - 0.5) / 31.0; // 4×4-ish ordered dither, one 5-bit step wide
  return floor((c + d) * 31.0 + 0.5) / 31.0;
}

void main() {
  vec2 px = vUv * res;
  vec3 col;
  if (mode == 1) col = halftone(px);
  else if (mode == 2) col = dither(px);
  else if (mode == 3) col = painterly(px);
  else if (mode == 4) col = inkStyle(px);
  else if (mode == 5) col = pixel(px);
  else col = ps1(px);
  col += (hash21(vUv * 1000.0 + time) - 0.5) * grain * 0.1;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
};

const BLUR_ROUNDS = 3;

export default function Effects() {
  const { gl, scene, camera, size } = useThree();
  const fx = usePlant((s) => s.spec.effect);

  const chain = useMemo(() => {
    const composer = new EffectComposer(gl);
    composer.addPass(new RenderPass(scene, camera));
    const blurs: ShaderPass[] = [];
    for (let i = 0; i < BLUR_ROUNDS * 2; i++) {
      const p = new ShaderPass(BlurShader);
      blurs.push(p);
      composer.addPass(p);
    }
    const ramp = new ShaderPass(RampShader);
    composer.addPass(ramp);
    const style = new ShaderPass(StyleShader);
    composer.addPass(style);
    return { composer, blurs, ramp, style };
  }, [gl, scene, camera]);

  useEffect(() => () => chain.composer.dispose(), [chain]);

  useEffect(() => {
    chain.composer.setPixelRatio(gl.getPixelRatio());
    chain.composer.setSize(size.width, size.height);
  }, [chain, gl, size]);

  // Settings → uniforms. Only the passes of the current mode are enabled (the last enabled one draws to the screen).
  useEffect(() => {
    const dream = fx.mode === "dream";
    chain.ramp.enabled = dream;
    chain.style.enabled = !dream;
    // Blur radius grows with the slider; it's relative to screen height so it looks the same at any size.
    const stepPx = fx.blur * size.height * 0.012;
    chain.blurs.forEach((p, i) => {
      const s = stepPx * (1 + Math.floor(i / 2) * 0.5); // later rounds reach further
      p.uniforms.dir.value.set(i % 2 === 0 ? s / size.width : 0, i % 2 === 0 ? 0 : s / size.height);
      p.enabled = dream && fx.blur > 0;
    });
    const u = chain.ramp.uniforms;
    const c = new THREE.Color();
    const toSrgb = (hex: string, out: THREE.Vector3) => {
      c.setStyle(hex, THREE.SRGBColorSpace);
      const srgb = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      out.set(srgb.r, srgb.g, srgb.b);
    };
    fx.ramp.forEach((hex, i) => toSrgb(hex, u.ramp.value[i]));
    const su = chain.style.uniforms;
    if (fx.mode in STYLE_MODE) su.mode.value = STYLE_MODE[fx.mode as keyof typeof STYLE_MODE];
    const dpr = gl.getPixelRatio();
    su.res.value.set(size.width * dpr, size.height * dpr);
    su.size.value = fx.size * dpr;
    su.levels.value = fx.levels;
    su.grain.value = fx.grain;
    toSrgb(fx.paper, su.paper.value);
    toSrgb(fx.ink, su.ink.value);
    fx.ramp.forEach((hex, i) => toSrgb(hex, su.ramp.value[i]));
    u.contrast.value = fx.contrast;
    u.offset.value = fx.offset;
    u.repeat.value = fx.repeat;
    u.aberration.value = fx.aberration;
    u.grain.value = fx.grain;
  }, [chain, fx, size, gl]);

  // Priority 1 = we draw the frame instead of react-three-fiber's default render.
  useFrame((state) => {
    chain.ramp.uniforms.time.value = state.clock.elapsedTime % 100;
    chain.style.uniforms.time.value = state.clock.elapsedTime % 100;
    chain.composer.render();
  }, 1);

  return null;
}
