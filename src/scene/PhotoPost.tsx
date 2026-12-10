// Photo look 照片感: makes the render read like a macro photograph of a real plant instead of a 3D model.
// The scene is drawn into an off-screen target (with its real depth, so wind / sway / bloom deformations are
// included), then two full-screen passes:
//   1. ambient occlusion (SAO-style, from depth only): where surfaces crowd together — inside the flower, where a
//      leaf meets the stem, under petals — less sky light reaches, so they get darker
//   2. depth of field (focus on the orbit target, a gathered disk blur that keeps sharp things from bleeding), a
//      soft out-of-focus garden behind the plant (or the plain Background color), a little aerial haze toward the
//      distance, ACES tone mapping (the renderer's own), a lens vignette and fine film grain.
// Only for realistic materials (Natural / Pearl): drawn looks, Dream and Glitch write their own final colors and
// would be changed by the tone mapping here. Mounted by Viewport.tsx; takes over the frame (useFrame priority 1).
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { HASH, NOISE } from "./glsl";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = /* glsl */ `
#include <packing>
uniform sampler2D tDepth;
uniform mat4 uProjInv;
uniform float uNear, uFar;
uniform vec2 uRes;
varying vec2 vUv;
float rawDepth(vec2 uv) { return texture2D(tDepth, uv).x; }
// View-space position of the surface at uv.
vec3 viewPos(vec2 uv) {
  float d = rawDepth(uv);
  vec4 p = uProjInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

const AO_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform float uRadius, uStrength, uPxPerUnit;
${COMMON}
${HASH}
void main() {
  vec4 c = texture2D(tColor, vUv);
  float d = rawDepth(vUv);
  if (d >= 1.0) { gl_FragColor = c; return; }
  vec3 P = viewPos(vUv);
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  if (dot(N, P) > 0.0) N = -N; // face the camera (thin double-sided blades)
  float rPx = clamp(uRadius * uPxPerUnit / max(-P.z, 1e-3), 3.0, 60.0); // world radius → pixels at this depth
  float occ = 0.0;
  float a0 = hash21(gl_FragCoord.xy) * 6.2832;
  const int S = 12;
  for (int i = 0; i < S; i++) {
    float t = (float(i) + 0.5) / float(S);
    float a = a0 + float(i) * 2.39996; // golden angle spiral
    vec2 off = vec2(cos(a), sin(a)) * rPx * t / uRes;
    vec3 v = viewPos(vUv + off) - P;
    float vv = dot(v, v);
    // Closer surfaces in front of the tangent plane occlude; far ones (another object behind) fade out.
    occ += max(dot(v, N) - 0.002 * -P.z, 0.0) / (vv + 1e-4) * (1.0 - smoothstep(uRadius * uRadius, 4.0 * uRadius * uRadius, vv));
  }
  float ao = clamp(1.0 - uStrength * occ * uRadius / float(S) * 2.0, 0.35, 1.0);
  gl_FragColor = vec4(c.rgb * ao, c.a);
}`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform mat4 uCamWorld;
uniform float uFocus, uAperture, uMaxBlur, uTime, uGarden, uHaze, uVignette, uGrain, uBackDim, uKeepWhite;
uniform vec3 uBg, uBgTop;
${COMMON}
${HASH}
${NOISE}
// Circle of confusion in pixels for view depth z (positive distance).
float coc(float z) { return clamp(abs(1.0 / uFocus - 1.0 / z) * uFocus * uAperture, 0.0, 1.0) * uMaxBlur; }
float viewDist(vec2 uv) { float d = rawDepth(uv); return d >= 1.0 ? 1e4 : -viewPos(uv).z; }

// Out-of-focus garden: soft greens, a brighter sky band, round bokeh highlights. Looked up by view direction so it
// turns when the camera orbits (it is "far away").
vec3 garden(vec3 dir) {
  float el = dir.y;
  float az = atan(dir.z, dir.x);
  vec2 q = vec2(az, el) * 2.2; // same scale both ways, so bokeh stays round
  float n = noise3(vec3(q * 1.3, 0.0)) * 0.6 + noise3(vec3(q * 3.1, 4.0)) * 0.4;
  vec3 deep = vec3(0.035, 0.07, 0.035), leafy = vec3(0.12, 0.2, 0.07), sun = vec3(0.42, 0.45, 0.25), sky = vec3(0.55, 0.65, 0.7);
  vec3 c = mix(deep, leafy, smoothstep(0.3, 0.75, n));
  c = mix(c, sun, smoothstep(0.62, 0.9, n) * 0.6);
  c = mix(c, sky, smoothstep(0.15, 0.7, el) * 0.55);     // light through the canopy above
  c = mix(c, deep * 0.8, smoothstep(0.0, -0.4, el));       // darker down low
  // Bokeh: soft discs on a jittered grid, some bright.
  vec2 g = q * 4.0;
  vec2 cell = floor(g);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = cell + vec2(i, j);
    vec2 ctr = id + vec2(hash21(id), hash21(id + 7.1));
    float r = 0.15 + 0.25 * hash21(id + 3.3);
    float on = step(0.72, hash21(id + 11.0));
    float disc = 1.0 - smoothstep(r * 0.8, r, length(g - ctr));
    c += on * disc * mix(vec3(0.45, 0.55, 0.25), vec3(0.8, 0.78, 0.55), hash21(id + 5.0)) * 0.22 * smoothstep(-0.15, 0.3, el);
  }
  return c;
}

void main() {
  float z = viewDist(vUv);
  bool sky = z > 9e3;
  vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dir = normalize((uCamWorld * vec4(normalize(vp.xyz / vp.w), 0.0)).xyz);
  vec3 back = uGarden > 0.5 ? garden(dir) * uBackDim : uBg; // what lies beyond this pixel (cinema light: darker garden)
  vec3 col;
  if (sky) {
    // a plain backdrop may be a gradient, the same as the scene's (sky blue at the top, white below; garden 2026-12-10)
    col = uGarden > 0.5 ? back : mix(uBg, uBgTop, smoothstep(0.35, 1.0, vUv.y));
  } else {
    // Gather: a golden-spiral disk; a neighbour counts when its own blur reaches this pixel (a blurry foreground
    // still spreads over what is behind it), or when it lies behind this pixel (our own blur). So a sharp flower
    // never smears a halo onto the blurry ground behind it.
    float c0 = coc(z);
    vec3 sum = texture2D(tColor, vUv).rgb;
    float wsum = 1.0;
    if (c0 > 0.6) {
      const int S = 24;
      for (int i = 0; i < S; i++) {
        float t = sqrt((float(i) + 0.5) / float(S));
        float a = float(i) * 2.39996;
        vec2 off = vec2(cos(a), sin(a)) * t * c0;
        vec2 uv = vUv + off / uRes;
        float zs = viewDist(uv);
        float cs = zs > 9e3 ? c0 : coc(zs);
        float w = smoothstep(length(off) - 1.0, length(off) + 1.0, max(cs, c0 * step(z, zs)));
        sum += texture2D(tColor, uv).rgb * w;
        wsum += w;
      }
    }
    col = sum / wsum;
    #ifdef TONE_MAPPING
      col = toneMapping(col);
      // Keep white: scale so pure white stays pure white (a white world's invisible floor must match the background).
      if (uKeepWhite > 0.5) col /= toneMapping(vec3(1.0));
    #endif
    // Aerial haze: far things fade into the backdrop behind them, so the ground melts into it with no horizon line.
    col = mix(col, back, 1.0 - exp(-max(z - uFocus, 0.0) * uHaze));
  }
  // Lens vignette and fine grain (in display space).
  vec2 vq = vUv - 0.5;
  col *= 1.0 - 0.32 * uVignette * smoothstep(0.25, 0.85, dot(vq, vq) * 2.2);
  gl_FragColor = linearToOutputTexel(vec4(col, 1.0));
  gl_FragColor.rgb += (hash21(vUv * uRes + fract(uTime) * 97.0) - 0.5) * uGrain;
}`;

function makeTarget(depth: boolean) {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: depth ? 4 : 0 });
  if (depth) rt.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  return rt;
}

/**
 * `vignette` 0 – 1 scales the lens darkening (the white world keeps its corners almost white). `cinema` 0 – 1 (0 =
 * soft light): the "stage 3" finish — harder ambient occlusion in crevices, a stronger vignette, more film grain and
 * a darker out-of-focus garden, growing with the scene's Darkness.
 */
export default function PhotoPost({ garden, background, backgroundTop, vignette = 1, cinema = 0, dof = true, haze = true, keepWhite = false }: {
  garden: boolean;
  background: string;
  backgroundTop?: string; // the top of a gradient backdrop (bottom = background)
  vignette?: number;
  cinema?: number;
  dof?: boolean; // depth of field (off for a wide view such as the Digital Garden bed)
  haze?: boolean; // aerial haze toward the backdrop
  keepWhite?: boolean; // white stays white after tone mapping (Digital Garden: white floor on a white background)
}) {
  const { gl, scene, camera, size } = useThree();
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;

  const chain = useMemo(() => {
    const sceneRT = makeTarget(true);
    const aoRT = makeTarget(false);
    const quadGeo = new THREE.BufferGeometry();
    quadGeo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); // one big triangle
    const shared = {
      tDepth: { value: sceneRT.depthTexture },
      uProjInv: { value: new THREE.Matrix4() },
      uNear: { value: 0.01 },
      uFar: { value: 100 },
      uRes: { value: new THREE.Vector2(1, 1) },
    };
    const ao = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: AO_FRAG,
      uniforms: { ...shared, tColor: { value: sceneRT.texture }, uRadius: { value: 0.03 }, uStrength: { value: 1.2 }, uPxPerUnit: { value: 500 } },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const final = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FINAL_FRAG,
      uniforms: {
        ...shared,
        tColor: { value: aoRT.texture },
        uCamWorld: { value: new THREE.Matrix4() },
        uFocus: { value: 2 },
        uAperture: { value: 1.4 },
        uMaxBlur: { value: 10 },
        uTime: { value: 0 },
        uGarden: { value: 1 },
        uVignette: { value: 1 },
        uGrain: { value: 0.018 },
        uBackDim: { value: 1 },
        uKeepWhite: { value: 0 },
        uHaze: { value: 0.45 },
        uBg: { value: new THREE.Color() },
        uBgTop: { value: new THREE.Color() },
      },
      depthTest: false,
      depthWrite: false,
    });
    const aoMesh = new THREE.Mesh(quadGeo, ao);
    const finalMesh = new THREE.Mesh(quadGeo, final);
    aoMesh.frustumCulled = finalMesh.frustumCulled = false;
    const aoScene = new THREE.Scene().add(aoMesh);
    const finalScene = new THREE.Scene().add(finalMesh);
    const quadCam = new THREE.Camera();
    return { sceneRT, aoRT, quadGeo, ao, final, aoScene, finalScene, quadCam };
  }, []);

  useEffect(
    () => () => {
      chain.sceneRT.depthTexture?.dispose();
      chain.sceneRT.dispose();
      chain.aoRT.dispose();
      chain.quadGeo.dispose();
      chain.ao.dispose();
      chain.final.dispose();
    },
    [chain],
  );

  useEffect(() => {
    const dpr = gl.getPixelRatio();
    const w = Math.max(1, Math.floor(size.width * dpr)), h = Math.max(1, Math.floor(size.height * dpr));
    chain.sceneRT.setSize(w, h);
    chain.aoRT.setSize(w, h);
    chain.ao.uniforms.uRes.value.set(w, h);
    chain.final.uniforms.uMaxBlur.value = 5 * dpr * Math.min(2, h / 700);
  }, [chain, gl, size]);

  useEffect(() => {
    chain.final.uniforms.uGarden.value = garden ? 1 : 0;
    chain.final.uniforms.uVignette.value = vignette * (1 + 0.9 * cinema);
    chain.final.uniforms.uGrain.value = 0.018 + 0.02 * cinema;
    chain.final.uniforms.uBackDim.value = 1 - 0.55 * cinema;
    chain.ao.uniforms.uStrength.value = 1.2 + 1.4 * cinema;
    chain.ao.uniforms.uRadius.value = 0.03 + 0.02 * cinema;
    chain.final.uniforms.uAperture.value = dof ? 1.4 : 0;
    chain.final.uniforms.uHaze.value = haze ? 0.45 : 0;
    chain.final.uniforms.uKeepWhite.value = keepWhite ? 1 : 0;
    // The plain background is shown as picked (sRGB), not tone mapped.
    (chain.final.uniforms.uBg.value as THREE.Color).set(background);
    (chain.final.uniforms.uBgTop.value as THREE.Color).set(backgroundTop ?? background);
  }, [chain, garden, background, backgroundTop, vignette, cinema, dof, haze, keepWhite]);

  useFrame((state) => {
    const cam = camera as THREE.PerspectiveCamera;
    const u = chain.ao.uniforms; // shared uniform objects with the final pass
    u.uProjInv.value.copy(cam.projectionMatrixInverse);
    u.uNear.value = cam.near;
    u.uFar.value = cam.far;
    // Pixels per world unit at distance 1: how big uRadius looks on screen.
    u.uPxPerUnit.value = u.uRes.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2));
    const f = chain.final.uniforms;
    f.uCamWorld.value.copy(cam.matrixWorld);
    f.uFocus.value = Math.max(0.05, controls ? cam.position.distanceTo(controls.target) : 2);
    f.uTime.value = state.clock.elapsedTime;

    gl.setRenderTarget(chain.sceneRT);
    gl.render(scene, camera);
    gl.setRenderTarget(chain.aoRT);
    gl.render(chain.aoScene, chain.quadCam);
    gl.setRenderTarget(null);
    gl.render(chain.finalScene, chain.quadCam);
  }, 1);

  return null;
}
