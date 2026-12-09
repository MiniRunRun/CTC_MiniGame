// Aura 光晕 screen effect (plant/spec.ts AuraSpec), after the owner's red-head reference: a soft red glow on black
// that spills far past the subject's outline, with hard-edged flat patches of cool contrasting colors inside.
//
// Input: the scene drawn with no background (Effects.tsx clears to alpha 0 for Aura), so alpha = the silhouette.
//   1. melt:  a small blur at half size → the picture with rounded, blobby shapes (patch shapes come from here)
//   2. glow:  a big blur at quarter size, three rounds reaching further each time → the silhouette as a soft cloud
//   3. paint: glow amount → background → edge → body → core colors;
//             patches: where the (partly melted) picture is brighter than its surroundings (local contrast) above
//             `cut` → palette color of its brightness step (`levels` flat steps); much darker → dark strokes; hard edges (antialiased by one pixel)
//             vignette + grain. Writes sRGB straight to the screen, like the other effects.
import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/examples/jsm/postprocessing/Pass.js";
import type { AuraSpec } from "../plant/spec";
import { HASH, NOISE, rampN } from "./glsl";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const BLUR = new THREE.ShaderMaterial({
  uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: VERT,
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
  depthTest: false,
  depthWrite: false,
});

const PAINT = new THREE.ShaderMaterial({
  uniforms: {
    tSharp: { value: null },
    tMelt: { value: null },
    tGlow: { value: null },
    glowRamp: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    bg: { value: new THREE.Vector3() },
    pal: { value: Array.from({ length: 5 }, () => new THREE.Vector3()) }, // rampN reads 5; the 5th repeats the 4th
    strength: { value: 1 },
    levels: { value: 4 },
    cut: { value: 0.45 },
    dark: { value: 0.3 },
    melt: { value: 0.5 },
    opacity: { value: 0.9 },
    flow: { value: 0 },
    grain: { value: 0.25 },
    time: { value: 0 },
  },
  vertexShader: VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D tSharp, tMelt, tGlow;
uniform vec3 glowRamp[3], bg, pal[5];
uniform float strength, levels, cut, dark, melt, opacity, flow, grain, time;
varying vec2 vUv;
${HASH}
${NOISE}
${rampN("pal", "4.0")}

// Perceptual brightness of a color stored with its coverage (alpha): divide the coverage back out first.
float luma(vec4 c) {
  vec3 rgb = c.rgb / max(c.a, 0.001);
  return pow(clamp(dot(rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 1.0 / 2.2);
}

void main() {
  vec4 sharp = texture2D(tSharp, vUv);
  vec4 soft = texture2D(tMelt, vUv);
  vec4 glow = texture2D(tGlow, vUv);

  // Layer 1 — glow: mostly how much subject is nearby, a little of how bright it is (pinker where it's lit).
  float g = glow.a * mix(0.8, 1.15, luma(glow)) * strength;
  vec3 col = bg;
  col = mix(col, glowRamp[0], smoothstep(0.0, 0.3, g));
  col = mix(col, glowRamp[1], smoothstep(0.25, 0.65, g));
  col = mix(col, glowRamp[2], smoothstep(0.85, 1.35, g));

  // Layer 2 — patches: the picture (partly melted into blobs), cut into flat levels.
  vec4 src = mix(sharp, soft, melt);
  float inside = smoothstep(0.35, 0.6, src.a);
  float l = luma(src);
  // Local contrast: how much brighter than its surroundings (the glow is the surroundings' average), so patches
  // land on highlights and details, not everywhere a light material is bright.
  float h = clamp((l - luma(glow)) * 2.5 + 0.5, 0.0, 1.0);
  h += flow * (noise3(vec3(vUv * 5.0, time * 0.25)) - 0.5) * 0.35;
  float aa = fwidth(h) + 0.002;
  float bright = smoothstep(1.0 - cut - aa, 1.0 - cut + aa, h);
  float darkStroke = 1.0 - smoothstep(dark * 0.4 - aa, dark * 0.4 + aa, h);
  float q = floor(clamp(l, 0.0, 0.999) * levels) / max(levels - 1.0, 1.0); // flat step of the brightness, 0–1
  vec3 patchCol = rampColor(clamp(q, 1.0 / 3.0, 1.0)); // bright patches use palette 2–4
  col = mix(col, patchCol, bright * inside * opacity);
  col = mix(col, pal[0], darkStroke * inside * opacity * step(0.001, dark));

  vec2 v = vUv - 0.5;
  col *= 1.0 - 0.3 * smoothstep(0.25, 0.9, dot(v, v) * 2.2);
  col += (hash21(vUv * 1000.0 + time) - 0.5) * grain * 0.12;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0); // already sRGB
}`,
  depthTest: false,
  depthWrite: false,
});

const toSrgb = (hex: string, out: THREE.Vector3) => {
  const c = new THREE.Color().setStyle(hex, THREE.SRGBColorSpace).getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
  out.set(c.r, c.g, c.b);
};

export class AuraPass extends Pass {
  private quad = new FullScreenQuad();
  private blur = BLUR.clone();
  private paint = PAINT.clone();
  private meltA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private meltB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private glowA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private glowB = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  private w = 1;
  private h = 1;
  private spec: AuraSpec | null = null;

  apply(a: AuraSpec) {
    this.spec = a;
    const u = this.paint.uniforms;
    a.glowRamp.forEach((hex, i) => toSrgb(hex, u.glowRamp.value[i]));
    toSrgb(a.background, u.bg.value);
    for (let i = 0; i < 5; i++) toSrgb(a.palette[Math.min(i, a.palette.length - 1)], u.pal.value[i]);
    u.strength.value = a.strength;
    u.levels.value = a.levels;
    u.cut.value = a.cut;
    u.dark.value = a.dark;
    u.melt.value = a.melt;
    u.opacity.value = a.opacity;
    u.flow.value = a.flow;
    u.grain.value = a.grain;
  }

  tick(t: number) {
    this.paint.uniforms.time.value = t % 100;
  }

  setSize(width: number, height: number) {
    this.w = width;
    this.h = height;
    this.meltA.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    this.meltB.setSize(Math.max(1, width >> 1), Math.max(1, height >> 1));
    this.glowA.setSize(Math.max(1, width >> 2), Math.max(1, height >> 2));
    this.glowB.setSize(Math.max(1, width >> 2), Math.max(1, height >> 2));
  }

  private pass(renderer: THREE.WebGLRenderer, from: THREE.Texture, to: THREE.WebGLRenderTarget, dx: number, dy: number) {
    this.blur.uniforms.tDiffuse.value = from;
    this.blur.uniforms.dir.value.set(dx, dy);
    this.quad.material = this.blur;
    renderer.setRenderTarget(to);
    this.quad.render(renderer);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
    const a = this.spec;
    if (!a) return;
    // Radii are relative to the screen height, so the look is the same at any size (w, h are device pixels).
    const melt = 0.5 + a.melt * this.h * 0.004; // px per tap
    this.pass(renderer, readBuffer.texture, this.meltA, melt / this.w, 0);
    this.pass(renderer, this.meltA.texture, this.meltB, 0, melt / this.h);
    const glow = 1 + a.glow * this.h * 0.012;
    let src: THREE.Texture = this.meltB.texture;
    for (let r = 0; r < 3; r++) {
      const s = glow * (1 + r * 0.8); // later rounds reach further
      this.pass(renderer, src, this.glowA, s / this.w, 0);
      this.pass(renderer, this.glowA.texture, this.glowB, 0, s / this.h);
      src = this.glowB.texture;
    }
    const u = this.paint.uniforms;
    u.tSharp.value = readBuffer.texture;
    u.tMelt.value = this.meltB.texture;
    u.tGlow.value = this.glowB.texture;
    this.quad.material = this.paint;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.blur.dispose();
    this.paint.dispose();
    this.quad.dispose();
    [this.meltA, this.meltB, this.glowA, this.glowB].forEach((t) => t.dispose());
  }
}
