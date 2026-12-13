// Aura 光晕 material (Layers A / B, any flower part): the owner's red-head reference on the part itself. The screen
// effect of the same name (auraFx.ts) works on the whole picture; this one is a Style, so it can be layered, masked
// with Mix and sent to parts like every other material. Same AuraSpec, two extra numbers (scale, light).
//
// Per pixel:  glow = how much the part faces you (Light mixes in the key light), varied by soft noise × Strength
//                    → Glow ramp: edge → body → core (dark red outline, red body, pink where it faces you)
//             patches: a liquid noise field in part space (Scale = size, Melt = how blobby / bent), weighted toward
//                    the lit side; above Amount → flat Patch color bands from the patch edge inward (Levels); thin dark
//                    strokes along the field's mid line (Dark strokes)
//             grain.
// Halo shell (Glow → Spread > 0): an enlarged copy of the part drawn behind it, added on top in the body color,
// brightest where it faces you → the glow reaches past the outline (a material can't paint the background itself).
import * as THREE from "three";
import { AURA_DEFAULT, type AuraSpec } from "../plant/spec";
import { HASH, NOISE, rampN, SOFT_FRAG, SOFT_HEAD, SOFT_MAIN } from "./glsl";

const vertexShader = /* glsl */ `
#include <common>
${SOFT_HEAD}
uniform vec3 uCenter;    // halo shell grows around this point
uniform float uInflate;  // halo shell size (0 for the part itself)
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  transformed = uCenter + (transformed - uCenter) * (1.0 + uInflate);
  #include <project_vertex>
  ${SOFT_MAIN}
  vNormalV = normalize(transformedNormal);
  vViewPos = -mvPosition.xyz;
  vObj = position;
}`;

const fragmentShader = /* glsl */ `
${SOFT_FRAG}
uniform float uTime, uSize, uHalo;
uniform float uStrength, uLevels, uCut, uDark, uMelt, uOpacity, uFlow, uGrain, uScale, uLight;
uniform vec3 uGlow[3], pal[5], uLightDir;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
${HASH}
${NOISE}
${rampN("pal", "4.0")}
float auFbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return s / 0.9375;
}
void main() {
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewPos);
  float facing = abs(dot(n, v));

  if (uHalo > 0.5) {
    gl_FragColor = vec4(uGlow[1] * uStrength, pow(facing, 2.0) * 0.55 * softGlow());
    #include <colorspace_fragment>
    return;
  }

  float lit = clamp(dot(n * (gl_FrontFacing ? 1.0 : -1.0), normalize(uLightDir)) * 0.5 + 0.5, 0.0, 1.0);
  vec3 p = vObj / uSize * uScale + vec3(0.0, uTime * 0.12, uTime * 0.08) * (0.3 + uFlow);

  // Layer 1 — glow body.
  float g = mix(pow(facing, 1.3), lit, uLight) * 0.8;
  g += (auFbm(p * 0.6 + 3.1) - 0.5) * 0.35;
  g *= uStrength;
  vec3 col = uGlow[0];
  col = mix(col, uGlow[1], smoothstep(0.1, 0.45, g));
  col = mix(col, uGlow[2], smoothstep(0.75, 1.15, g));

  // Layer 2 — patches: liquid noise (Melt bends it into blobs), leaning toward the lit side.
  vec3 q = vec3(auFbm(p), auFbm(p + 5.2), auFbm(p + 9.7));
  float f = auFbm(p + q * (0.5 + uMelt * 3.0));
  float h = f + (lit - 0.5) * 0.35;
  float aa = fwidth(h) + 0.002;
  float th = 0.79 - uCut * 0.4; // Amount 0 → only the strongest highlights, 1 → about half the surface
  float bright = smoothstep(th - aa, th + aa, h);
  // Inside a patch: flat color bands (Levels) from its edge inward → palette 2 → 4 (sage, cyan, lavender).
  float level = floor(clamp((h - th) / 0.22, 0.0, 0.999) * uLevels) / max(uLevels - 1.0, 1.0);
  col = mix(col, rampColor(mix(1.0 / 3.0, 1.0, level)), bright * uOpacity);
  float w = uDark * 0.05;
  float stroke = 1.0 - smoothstep(w - aa, w + aa, abs(f - 0.47));
  col = mix(col, pal[0], stroke * uOpacity * step(0.001, uDark) * (1.0 - bright));

  col += (hash21(gl_FragCoord.xy + fract(uTime * 7.0) * 97.0) - 0.5) * uGrain * 0.12;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}`;

export interface AuraPart {
  size: number;
  doubleSide?: boolean;
  /** Center to grow the halo shell around; set together with halo = true. */
  center?: THREE.Vector3;
  halo?: boolean;
  /** The halo is around a flat blade (glsl.ts SOFT_*): fade it out toward the rim. */
  blade?: boolean;
}

export function makeAuraMaterial(spec: AuraSpec | undefined, part: AuraPart): THREE.ShaderMaterial {
  const a = { ...AURA_DEFAULT, ...spec };
  const halo = !!part.halo;
  const pal = Array.from({ length: 5 }, (_, i) => new THREE.Color(a.palette[Math.min(i, a.palette.length - 1)]));
  return new THREE.ShaderMaterial({
    defines: halo && part.blade ? { SOFT_BLADE: 1 } : {},
    vertexShader,
    fragmentShader,
    side: part.doubleSide || halo ? THREE.DoubleSide : THREE.FrontSide,
    transparent: halo,
    depthWrite: !halo,
    blending: halo ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: Math.max(part.size, 0.02) },
      uHalo: { value: halo ? 1 : 0 },
      uCenter: { value: part.center ?? new THREE.Vector3() },
      uInflate: { value: halo ? a.glow * 0.5 : 0 },
      uGlow: { value: a.glowRamp.map((h) => new THREE.Color(h)) }, // linear; colorspace_fragment converts back
      pal: { value: pal },
      uStrength: { value: a.strength },
      uLevels: { value: a.levels },
      uCut: { value: a.cut },
      uDark: { value: a.dark },
      uMelt: { value: a.melt },
      uOpacity: { value: a.opacity },
      uFlow: { value: a.flow },
      uGrain: { value: a.grain },
      uScale: { value: a.scale ?? 2.5 },
      uLight: { value: a.light ?? 0.35 },
      uLightDir: { value: new THREE.Vector3(0.5, 0.8, 0.6) }, // view space: from upper right, like the key light
    },
  });
}
