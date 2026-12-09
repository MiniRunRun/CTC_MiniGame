// Outer glow on the hovered / selected part (player flower editor; owner, 2026-12-09: "the picked part should glow
// outward, not be covered in green"). A soft green halo around the part's silhouette, outside it only, so the part
// itself keeps its own look.
// How, each frame (this takes over the canvas's rendering, useFrame priority 1):
//   1. draw the scene as usual;
//   2. draw only the picked part's meshes (found by userData.pickPart, set in Plant.tsx) with their own materials into
//      a mask target whose alpha is "part here" (so the mask follows wind and sway exactly);
//   3. blur the mask (two separable passes at half size, twice for a wide soft falloff);
//   4. paint the glow over the picture where the blurred mask is and the sharp mask isn't, with normal blending, so
//      it shows on the white background too (an additive glow like three's OutlinePass vanishes on white).
// Parts in front of the picked one are drawn over by the glow too, so the glow reads as "around" the part.
import { useContext, useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { PartPickContext } from "./Plant";

const LAYER = 7; // the picked part's meshes join this layer for the mask pass
const COLOR = new THREE.Color("#36ff6b");
const HOVER = 1.0, SELECTED = 0.75; // glow strength

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
void main() {
  // 9 taps, gaussian weights
  float w[5]; w[0] = 0.227; w[1] = 0.195; w[2] = 0.122; w[3] = 0.054; w[4] = 0.016;
  float a = texture2D(tMap, vUv).a * w[0];
  for (int i = 1; i < 5; i++) {
    a += texture2D(tMap, vUv + uDir * float(i)).a * w[i];
    a += texture2D(tMap, vUv - uDir * float(i)).a * w[i];
  }
  gl_FragColor = vec4(1.0, 1.0, 1.0, a);
}`;
const GLOW_FRAG = /* glsl */ `
uniform sampler2D tBlur; uniform sampler2D tMask; uniform vec3 uColor; uniform float uStrength; varying vec2 vUv;
void main() {
  float b = texture2D(tBlur, vUv).a;
  float inside = texture2D(tMask, vUv).a;
  float a = clamp(b * 2.2, 0.0, 1.0) * (1.0 - inside) * uStrength;
  gl_FragColor = vec4(uColor, a);
}`;

export default function PickGlow() {
  const pick = useContext(PartPickContext);
  const target = pick?.hover ?? pick?.selected ?? null;
  const strength = pick?.hover ? HOVER : SELECTED;
  const { gl, scene, camera, size } = useThree();

  const fx = useMemo(() => {
    const rt = (w: number, h: number) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    const mask = rt(1, 1), a = rt(1, 1), b = rt(1, 1);
    const blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false });
    const glow = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tBlur: { value: b.texture }, tMask: { value: mask.texture }, uColor: { value: COLOR }, uStrength: { value: 1 } },
    });
    return { mask, a, b, blur, glow, quad: new FullScreenQuad(blur) };
  }, []);
  useEffect(() => () => { fx.mask.dispose(); fx.a.dispose(); fx.b.dispose(); fx.blur.dispose(); fx.glow.dispose(); fx.quad.dispose(); }, [fx]);
  useEffect(() => {
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, Math.round(size.width * dpr)), h = Math.max(1, Math.round(size.height * dpr));
    fx.mask.setSize(w, h);
    fx.a.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    fx.b.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }, [fx, gl, size]);

  const clear = useMemo(() => new THREE.Color(), []);
  useFrame(() => {
    gl.setRenderTarget(null);
    gl.render(scene, camera);
    if (!target) return;

    // the picked part's meshes
    const meshes: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (o.userData.pickPart === target) o.traverse((m) => { if ((m as THREE.Mesh).isMesh) meshes.push(m); });
    });
    if (!meshes.length) return;

    // 2. mask: only those meshes, own materials, alpha = coverage
    const bg = scene.background, camMask = camera.layers.mask, clearAlpha = gl.getClearAlpha();
    gl.getClearColor(clear);
    meshes.forEach((m) => m.layers.enable(LAYER));
    scene.background = null;
    camera.layers.set(LAYER);
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(fx.mask);
    gl.clear();
    gl.render(scene, camera);
    camera.layers.mask = camMask;
    scene.background = bg;
    meshes.forEach((m) => m.layers.disable(LAYER));

    // 3. blur: mask → a (h) → b (v) → a (h) → b (v)
    fx.quad.material = fx.blur;
    const px = new THREE.Vector2(1 / fx.a.width, 1 / fx.a.height).multiplyScalar(2.2);
    const pass = (src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget, x: number, y: number) => {
      fx.blur.uniforms.tMap.value = src.texture;
      fx.blur.uniforms.uDir.value.set(px.x * x, px.y * y);
      gl.setRenderTarget(dst);
      gl.clear();
      fx.quad.render(gl);
    };
    pass(fx.mask, fx.a, 1, 0);
    pass(fx.a, fx.b, 0, 1);
    pass(fx.b, fx.a, 1, 0);
    pass(fx.a, fx.b, 0, 1);
    gl.setClearColor(clear, clearAlpha);

    // 4. glow over the picture
    gl.setRenderTarget(null);
    const auto = gl.autoClear;
    gl.autoClear = false;
    fx.glow.uniforms.uStrength.value = strength;
    fx.quad.material = fx.glow;
    fx.quad.render(gl);
    gl.autoClear = auto;
  }, 1);
  return null;
}
