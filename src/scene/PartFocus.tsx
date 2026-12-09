// Part focus (player flower editor; owner, 2026-12-09: "no green glow; when you hover a part, the others fade, so that
// part stands out, with an ease-in / ease-out animation"). Hovering a part fades every other part toward the white
// background; leaving it fades them back. The fade eases in and out over FADE seconds.
// How, each frame (this takes over the canvas's rendering, useFrame priority 1):
//   1. draw the scene as usual;
//   2. draw only the focused part's meshes (found by userData.pickPart, set in Plant.tsx) in plain white into a mask
//      target (their own materials can't be used: glassy ones, with transmission, come out nearly transparent there);
//   3. soften and slightly widen the mask (one small blur), so the faded area meets the part without a jagged rim and
//      a part that sways a little off its rest pose stays fully clear;
//   4. paint the background colour over everything outside the mask, at the current fade amount: on the white
//      background that reads as the other parts' opacity going down.
// While fading out after the pointer leaves, the last hovered part stays the focus.
import { useContext, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { PartPickContext } from "./Plant";
import type { PartName } from "../plant/spec";

const LAYER = 7; // the focused part's meshes join this layer for the mask pass
const WHITE = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
const DIM = 0.8; // how far the other parts fade (0.8 → they keep 20% of their look)
const FADE = 0.35; // seconds for the fade in or out

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
void main() {
  float w[3]; w[0] = 0.4; w[1] = 0.22; w[2] = 0.08;
  float a = texture2D(tMap, vUv).a * w[0];
  for (int i = 1; i < 3; i++) {
    a += texture2D(tMap, vUv + uDir * float(i)).a * w[i];
    a += texture2D(tMap, vUv - uDir * float(i)).a * w[i];
  }
  gl_FragColor = vec4(1.0, 1.0, 1.0, a);
}`;
const FADE_FRAG = /* glsl */ `
uniform sampler2D tMask; uniform vec3 uColor; uniform float uAmount; varying vec2 vUv;
void main() {
  float inside = smoothstep(0.0, 0.3, texture2D(tMask, vUv).a);
  gl_FragColor = vec4(uColor, uAmount * (1.0 - inside));
}`;

/** 0 → 1 with a slow start and a slow end. */
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export default function PartFocus({ background = "#ffffff" }: { background?: string }) {
  const pick = useContext(PartPickContext);
  const hover = pick?.hover ?? null;
  const { gl, scene, camera, size } = useThree();

  const fx = useMemo(() => {
    const rt = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    const mask = rt(1, 1), a = rt(1, 1), b = rt(1, 1);
    const blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    const fade = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: FADE_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tMask: { value: b.texture }, uColor: { value: new THREE.Color() }, uAmount: { value: 0 } },
    });
    return { mask, a, b, blur, fade, quad: new FullScreenQuad(blur) };
  }, []);
  useEffect(() => () => { fx.mask.dispose(); fx.a.dispose(); fx.b.dispose(); fx.blur.dispose(); fx.fade.dispose(); fx.quad.dispose(); }, [fx]);
  useEffect(() => {
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, Math.round(size.width * dpr)), h = Math.max(1, Math.round(size.height * dpr));
    fx.mask.setSize(w, h);
    fx.a.setSize(w, h);
    fx.b.setSize(w, h);
  }, [fx, gl, size]);
  useEffect(() => { fx.fade.uniforms.uColor.value.set(background); }, [fx, background]);

  // fade state: progress p (0 = no focus, 1 = full focus), moved linearly in time, shown through easeInOut
  const st = useRef<{ p: number; part: PartName | null }>({ p: 0, part: null });
  const clear = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const s = st.current;
    if (hover) s.part = hover;
    s.p = Math.min(1, Math.max(0, s.p + (hover ? 1 : -1) * Math.min(dt, 0.1) / FADE));
    if (s.p === 0) s.part = null;

    gl.setRenderTarget(null);
    gl.render(scene, camera);
    const amount = easeInOut(s.p) * DIM;
    if (!s.part || amount <= 0.001) return;

    const meshes: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.userData.pickPart === s.part) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) meshes.push(m); });
    });

    // mask: only the focused part, in plain white
    const bg = scene.background, camMask = camera.layers.mask, clearAlpha = gl.getClearAlpha();
    gl.getClearColor(clear);
    meshes.forEach((m) => m.layers.enable(LAYER));
    scene.background = null;
    camera.layers.set(LAYER);
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(fx.mask);
    gl.clear();
    scene.overrideMaterial = WHITE;
    if (meshes.length) gl.render(scene, camera);
    scene.overrideMaterial = null;
    camera.layers.mask = camMask;
    scene.background = bg;
    meshes.forEach((m) => m.layers.disable(LAYER));

    // soften the edge: mask → a (h) → b (v)
    fx.quad.material = fx.blur;
    const pass = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) => {
      fx.blur.uniforms.tMap.value = src.texture;
      fx.blur.uniforms.uDir.value.set(x / dst.width, y / dst.height);
      gl.setRenderTarget(dst);
      gl.clear();
      fx.quad.render(gl);
    };
    pass(fx.mask, fx.a, 1, 0);
    pass(fx.a, fx.b, 0, 1);
    gl.setClearColor(clear, clearAlpha);

    // fade everything outside the part toward the background
    gl.setRenderTarget(null);
    const auto = gl.autoClear;
    gl.autoClear = false;
    fx.fade.uniforms.uAmount.value = amount;
    fx.quad.material = fx.fade;
    fx.quad.render(gl);
    gl.autoClear = auto;
  }, 1);
  return null;
}
