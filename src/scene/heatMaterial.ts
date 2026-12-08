// Heat 热感 material: the Heatfield look (owner's artifact "Heatfield", Photo heat) on the flower itself.
// Heatfield turns a picture's brightness into a heat value and reads a looping palette in bands; here the "picture"
// is the part's own light:
//   heat = facing (bright where the part faces you, 0 at its outline → halo bands round every edge)
//          mixed with direct light (n·L), plus warped fBm noise that bends the bands like liquid, plus ripple;
//   band = fract(heat × bands + shift), denser where heat changes fast (Rings → thin rainbow contour lines);
//   palette = a looping heat ramp (Solarize / Thermal / Solar / Acid), the hottest part burnt to the Core color;
//   grain on top. Animation → Pattern drifts the noise and cycles the palette.
import * as THREE from "three";
import { HEAT_DEFAULT, type HeatSpec } from "../plant/spec";
import { HASH, NOISE } from "./glsl";

/** Looping palettes (stop, color), from Heatfield; Solarize is the owner's solarized photo reference. */
export const HEAT_PALETTES: Record<HeatSpec["palette"], [number, string][]> = {
  solarize: [[0, "#020206"], [0.05, "#04040a"], [0.13, "#0a3cff"], [0.2, "#1e8bff"], [0.26, "#a8dcff"], [0.31, "#ffffff"], [0.4, "#f6c9a0"], [0.49, "#f0781e"], [0.57, "#b8460f"], [0.63, "#1a0804"], [0.67, "#e8321e"], [0.71, "#ffb020"], [0.745, "#3dff86"], [0.775, "#e83dd6"], [0.81, "#1e5bff"], [0.88, "#ffc21a"], [0.95, "#f08a1e"], [1, "#020206"]],
  thermal: [[0, "#04040a"], [0.09, "#0a26c9"], [0.19, "#2b8cff"], [0.26, "#bfe6ff"], [0.3, "#fff8ef"], [0.37, "#ffc08a"], [0.47, "#ff7a1a"], [0.57, "#f2361b"], [0.65, "#5a1206"], [0.69, "#120604"], [0.72, "#e83dd6"], [0.745, "#3dff86"], [0.77, "#1e5bff"], [0.85, "#ffb020"], [0.93, "#ff5a14"], [1, "#04040a"]],
  solar: [[0, "#050208"], [0.14, "#3a0a6e"], [0.28, "#d61f8a"], [0.42, "#ff7a1a"], [0.55, "#ffe14d"], [0.62, "#fffbe8"], [0.7, "#ffe14d"], [0.78, "#3de0ff"], [0.88, "#1430b8"], [1, "#050208"]],
  acid: [[0, "#020403"], [0.16, "#00ff9c"], [0.3, "#0b3cff"], [0.46, "#ff19c8"], [0.6, "#fff200"], [0.7, "#ffffff"], [0.78, "#ff3a1a"], [0.9, "#14002e"], [1, "#020403"]],
};

const paletteCache = new Map<string, THREE.DataTexture>();
/** 256×1 palette texture (sRGB), cached per palette and shared by every part. */
function paletteTexture(name: HeatSpec["palette"]): THREE.DataTexture {
  const hit = paletteCache.get(name);
  if (hit) return hit;
  const stops = HEAT_PALETTES[name];
  const d = new Uint8Array(256 * 4);
  const hex = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let j = 0;
    while (j < stops.length - 2 && t > stops[j + 1][0]) j++;
    const [p, ca] = stops[j], [q, cb] = stops[j + 1];
    const u = Math.min(1, Math.max(0, (t - p) / (q - p || 1)));
    const A = hex(ca), B = hex(cb); // sRGB bytes, blended like Heatfield
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.round(A[c] + (B[c] - A[c]) * u);
    d[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(d, 256, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  paletteCache.set(name, tex);
  return tex;
}

const vertexShader = /* glsl */ `
#include <common>
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vNormalV = normalize(transformedNormal);
  vViewPos = -mvPosition.xyz;
  vObj = position;
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uHtPal;
uniform float uTime, uHtSize;
uniform float uHtBands, uHtShift, uHtWarp, uHtScale, uHtRipple, uHtRings, uHtCore, uHtLight, uHtGrain, uHtCycle;
uniform vec3 uHtCoreColor, uHtLightDir;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
${HASH}
${NOISE}
float htFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}
float htHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewPos);
  float facing = abs(dot(n, v));
  float lit = clamp(dot(n * (gl_FrontFacing ? 1.0 : -1.0), normalize(uHtLightDir)) * 0.5 + 0.5, 0.0, 1.0);
  float heat = mix(pow(facing, 0.8), lit, uHtLight) * 0.85;
  // liquid warp + ripple, in part space (size-independent), drifting with time
  vec3 p = vObj / uHtSize * uHtScale + vec3(0.0, uTime * 0.15, uTime * 0.1);
  vec3 q = vec3(htFbm(p), htFbm(p + 5.2), htFbm(p + 9.7));
  heat += (htFbm(p + 3.0 * q) - 0.5) * uHtWarp;
  heat += (htFbm(p * 2.5 + q * 2.0) - 0.5) * uHtRipple * smoothstep(0.0, 0.15, heat);
  heat = clamp(heat, 0.0, 1.2);
  // Rings: bands crowd into thin contour lines where heat changes fast (outline, light edge, warp folds)
  float gr = length(vec2(dFdx(heat), dFdy(heat))) * 120.0;
  float dens = 1.0 + uHtRings * 6.0 * smoothstep(0.4, 5.0, gr);
  float b = fract(heat * uHtBands * dens + uHtShift + uTime * uHtCycle);
  vec3 col = texture2D(uHtPal, vec2(b, 0.5)).rgb;
  col = mix(col, uHtCoreColor, smoothstep(uHtCore, uHtCore + 0.012, heat));
  col += (htHash(gl_FragCoord.xy + fract(uTime * 7.0) * 97.0) - 0.5) * uHtGrain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}`;

export function makeHeatMaterial(spec: HeatSpec | undefined, size: number, doubleSide?: boolean): THREE.ShaderMaterial {
  const h = { ...HEAT_DEFAULT, ...spec };
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    toneMapped: false,
    uniforms: {
      uHtPal: { value: paletteTexture(h.palette) },
      uTime: { value: 0 },
      uHtSize: { value: Math.max(size, 0.02) },
      uHtBands: { value: h.bands },
      uHtShift: { value: h.shift },
      uHtWarp: { value: h.warp },
      uHtScale: { value: h.scale },
      uHtRipple: { value: h.ripple },
      uHtRings: { value: h.rings },
      uHtCore: { value: h.core },
      uHtCoreColor: { value: new THREE.Color(h.coreColor) },
      uHtLight: { value: h.light },
      uHtLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.6) }, // view space: from upper right, like the key light
      uHtGrain: { value: h.grain },
      uHtCycle: { value: h.cycle },
    },
  });
}
