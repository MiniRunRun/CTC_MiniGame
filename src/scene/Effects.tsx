// Screen effects (后期效果), drawn after the 3D scene. Only mounted when effect.mode !== "none".
//
// Dream 梦境 (from the user's reference image: melted shapes, pink halos, white background, rainbow fringes):
//   1. render the scene into a texture (RenderPass)
//   2. blur it a lot (separable Gaussian, horizontal + vertical, a few rounds) → shapes melt, edges get halos
//   3. gradient map: brightness → a 5-color ramp (optionally repeated = contour rings),
//      sampled 3 times with small offsets for color fringes, plus film grain. Writes sRGB straight to the screen.
// Mono 黑白照片 (from the user's black-and-white reference: patterned shapes on black, glowing whites):
//   render → one pass: brightness only, contrast / brightness, halation (bright parts bleed light into the dark
//   around them: two rings of taps on the over-bright parts), slight lens softness, a little vignette, film grain.
// Glitch 故障画面 (from the owner's Hydra references): one pass of our own Hydra-style ops, see glitchFx.ts.
// Aura 光晕 (from the owner's red-head reference): soft glow on black + hard flat patches, see auraFx.ts. The scene is
//   drawn without its background for Aura (CutoutRenderPass), so alpha = the subject's silhouette.
// Uses three.js' own EffectComposer; no extra library.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { usePlant } from "../state/store";
import { AURA_DEFAULT, GLITCH_FX_DEFAULT, MONO_DEFAULT, type EffectSpec } from "../plant/spec";
import { GlitchFxPass } from "./glitchFx";
import { AuraPass } from "./auraFx";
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

const MonoShader = {
  uniforms: {
    tDiffuse: { value: null },
    px: { value: new THREE.Vector2() }, // one pixel in UV
    contrast: { value: 1.5 },
    brightness: { value: 0 },
    halation: { value: 0.6 },
    soft: { value: 0.3 },
    grain: { value: 0.35 },
    time: { value: 0 },
  },
  vertexShader: VERTEX,
  fragmentShader: /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 px;
uniform float contrast, brightness, halation, soft, grain, time;
varying vec2 vUv;
${HASH}
float lum(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb;
  float l = pow(clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)), 0.0, 1.0), 1.0 / 2.2);
  return clamp((l - 0.5) * contrast + 0.5 + brightness, 0.0, 1.0);
}
void main() {
  float l = lum(vUv);
  // Lens softness: a small 4-tap blur mixed in.
  float r = 1.5 * soft;
  float b = (lum(vUv + px * vec2(r, r)) + lum(vUv + px * vec2(-r, r)) + lum(vUv + px * vec2(r, -r)) + lum(vUv + px * vec2(-r, -r))) * 0.25;
  l = mix(l, b, soft * 0.8);
  // Halation: light from bright parts nearby (two rings, 12 taps each, rotated per pixel to hide the pattern).
  float h = 0.0;
  float a0 = hash21(vUv * 731.0) * 6.2831853;
  for (int i = 0; i < 12; i++) {
    float a = a0 + float(i) * 0.5235988;
    vec2 d = vec2(cos(a), sin(a));
    h += smoothstep(0.55, 1.0, lum(vUv + d * px * 6.0)) * 0.6;
    h += smoothstep(0.55, 1.0, lum(vUv + d * px * 16.0)) * 0.4;
  }
  l += h / 12.0 * halation * 0.55 * (1.0 - l * 0.5);
  vec2 v = vUv - 0.5;
  l *= 1.0 - 0.35 * smoothstep(0.3, 0.9, dot(v, v) * 2.4);
  l += (hash21(vUv * 1000.0 + time) - 0.5) * grain * 0.16;
  gl_FragColor = vec4(vec3(clamp(l, 0.0, 1.0)), 1.0); // sRGB grey
}`,
};

const BLUR_ROUNDS = 3;

/** Draws the scene; with `cutout` on, without its background and cleared to alpha 0, so alpha = the subject. */
class CutoutRenderPass extends RenderPass {
  cutout = false;
  constructor(scene: THREE.Scene, camera: THREE.Camera) {
    super(scene, camera, undefined, new THREE.Color(0, 0, 0), 0);
  }
  render(...args: Parameters<RenderPass["render"]>) {
    const bg = this.scene.background;
    if (this.cutout) this.scene.background = null;
    this.clearAlpha = this.cutout ? 0 : 1;
    super.render(...args);
    this.scene.background = bg;
  }
}

/** `settings` overrides the flower's effect (the Lab passes its own Mono settings). */
export default function Effects({ settings }: { settings?: EffectSpec } = {}) {
  const { gl, scene, camera, size } = useThree();
  const flowerFx = usePlant((s) => s.spec.effect);
  const fx = settings ?? flowerFx;

  const chain = useMemo(() => {
    const composer = new EffectComposer(gl);
    const render = new CutoutRenderPass(scene, camera);
    composer.addPass(render);
    const blurs: ShaderPass[] = [];
    for (let i = 0; i < BLUR_ROUNDS * 2; i++) {
      const p = new ShaderPass(BlurShader);
      blurs.push(p);
      composer.addPass(p);
    }
    const ramp = new ShaderPass(RampShader);
    composer.addPass(ramp);
    const mono = new ShaderPass(MonoShader);
    composer.addPass(mono);
    const glitch = new GlitchFxPass();
    composer.addPass(glitch);
    const aura = new AuraPass();
    composer.addPass(aura);
    return { composer, render, blurs, ramp, mono, glitch, aura };
  }, [gl, scene, camera]);

  useEffect(
    () => () => {
      chain.glitch.dispose();
      chain.aura.dispose();
      chain.composer.dispose();
    },
    [chain],
  );

  useEffect(() => {
    chain.composer.setPixelRatio(gl.getPixelRatio());
    chain.composer.setSize(size.width, size.height);
  }, [chain, gl, size]);

  // Settings → uniforms.
  useEffect(() => {
    const isMono = fx.mode === "mono";
    const isGlitch = fx.mode === "glitch";
    const isAura = fx.mode === "aura";
    chain.ramp.enabled = !isMono && !isGlitch && !isAura;
    chain.mono.enabled = isMono;
    chain.glitch.enabled = isGlitch;
    chain.aura.enabled = isAura;
    chain.render.cutout = isAura;
    if (isAura) {
      chain.blurs.forEach((p) => (p.enabled = false));
      chain.aura.apply(fx.aura ?? AURA_DEFAULT);
      return;
    }
    if (isGlitch) {
      chain.blurs.forEach((p) => (p.enabled = false));
      chain.glitch.apply(fx.glitch ?? GLITCH_FX_DEFAULT, gl.getPixelRatio());
      return;
    }
    if (isMono) {
      chain.blurs.forEach((p) => (p.enabled = false));
      const m = fx.mono ?? MONO_DEFAULT;
      const u = chain.mono.uniforms;
      u.px.value.set(1 / size.width, 1 / size.height); // one CSS pixel
      u.contrast.value = m.contrast;
      u.brightness.value = m.brightness;
      u.halation.value = m.halation;
      u.soft.value = m.soft;
      u.grain.value = m.grain;
      return;
    }
    // Blur radius grows with the slider; it's relative to screen height so it looks the same at any size.
    const stepPx = fx.blur * size.height * 0.012;
    chain.blurs.forEach((p, i) => {
      const s = stepPx * (1 + Math.floor(i / 2) * 0.5); // later rounds reach further
      p.uniforms.dir.value.set(i % 2 === 0 ? s / size.width : 0, i % 2 === 0 ? 0 : s / size.height);
      p.enabled = fx.blur > 0;
    });
    const u = chain.ramp.uniforms;
    const c = new THREE.Color();
    fx.ramp.forEach((hex, i) => {
      c.setStyle(hex, THREE.SRGBColorSpace);
      const srgb = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
      u.ramp.value[i].set(srgb.r, srgb.g, srgb.b);
    });
    u.contrast.value = fx.contrast;
    u.offset.value = fx.offset;
    u.repeat.value = fx.repeat;
    u.aberration.value = fx.aberration;
    u.grain.value = fx.grain;
  }, [chain, fx, size, gl]);

  // Priority 1 = we draw the frame instead of react-three-fiber's default render.
  useFrame((state) => {
    chain.ramp.uniforms.time.value = state.clock.elapsedTime % 100;
    chain.mono.uniforms.time.value = state.clock.elapsedTime % 100;
    chain.glitch.tick(state.clock.elapsedTime);
    chain.aura.tick(state.clock.elapsedTime);
    chain.composer.render();
  }, 1);

  return null;
}
