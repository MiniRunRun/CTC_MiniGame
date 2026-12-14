// Frosted Dream 磨砂梦幻 material: after the owner's reference of four grainy glowing tubes (pink → white → teal,
// white → blue with flecks, brown → orange → mint, orange with pink diagonal stripes). What makes that look:
//   1. the part's Color ramp as a wide soft gradient, no light direction (unlit, like Dream);
//   2. heavy grain, which dithers WHERE on the ramp each pixel reads, so color bands turn into airbrush stipple;
//   3. edges that fade (grainy) into a light color, as if lit from inside and dissolving into the background;
//   4. an optional second layer (flecks / diagonal stripes) over just a stretch of the part's length.
// Grain is in screen pixels (like print or film grain), so it stays crisp at any size; pinned to the surface it
// would turn into shimmering sub-pixel noise on small parts.
import * as THREE from "three";
import { FROST_DEFAULT, type ColorSpec, type FrostSpec } from "../plant/spec";
import { ALONG, PART_COLOR } from "./glsl";
import { partColorUniforms } from "./partColor";

const vertexShader = /* glsl */ `
#include <common>
${ALONG}
#ifndef ATTR_ACROSS
#define ATTR_ACROSS
attribute float aAcross;
#endif
attribute vec2 aPiece;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vFrS; // (across 0–1, along 0–1)
varying vec2 vPiece;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vNormalV = normalize(transformedNormal);
  vViewPos = -mvPosition.xyz;
  vObj = position;
  vObjN = objectNormal;
  vFrS = vec2(aAcross, aAlong);
  vPiece = aPiece;
}`;

const fragmentShader = /* glsl */ `
uniform float uTime, uFrRound, uFrHold; // uFrHold 1: the grain stays (alive.ts)
uniform float uFrGrain, uFrGrainPx, uFrEdge, uFrSoft, uFrFlow;
uniform vec3 uFrEdgeColor;
uniform int uFrPat;
uniform vec3 uFrPatColor;
uniform float uFrPatAmount, uFrPatScale, uFrPatWidth, uFrPatTwist, uFrPatFrom, uFrPatTo, uFrPatFade;
varying vec3 vNormalV;
varying vec3 vViewPos;
varying vec3 vObj;
varying vec3 vObjN;
varying vec2 vFrS;
varying vec2 vPiece;
${PART_COLOR}

// Three independent grain values per screen cell. Sine-free hash (Dave Hoskins, "Hash without Sine", MIT): the
// sin-based hash21 shows a faint regular cross-hatch at pixel scale.
vec3 frHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
vec3 frGrain() {
  // Motion: grain flickers (re-rolled 10× a second) while the pattern clock runs
  return frHash(floor(gl_FragCoord.xy / uFrGrainPx) + floor(uTime * 10.0) * 37.0 * (1.0 - uFrHold)) - 0.5;
}

// Second layer: 0 – 1 where it shows.
float frPattern(vec3 g) {
  if (uFrPat == 0) return 0.0;
  // only over [from, to] of the length, fading in / out
  float a = vFrS.y;
  float f = max(uFrPatFade, 0.001);
  float band = smoothstep(uFrPatFrom - f, uFrPatFrom + f, a) * (1.0 - smoothstep(uFrPatTo - f, uFrPatTo + f, a));
  band = clamp(band + g.z * uFrGrain * 0.5, 0.0, 1.0); // grainy fade, like the reference
  float m;
  if (uFrPat == 1) {
    // flecks 碎点 (terrazzo): high bits of two noise octaves → irregular chips of different sizes
    vec3 p = vObj * uPcScale * uFrPatScale * 0.35 + vec3(0.0, -uTime * 0.6, 0.0); // flecks slide along
    float n = noise3(p) * 0.65 + noise3(p * 2.7 + 7.0) * 0.35;
    float th = mix(0.8, 0.6, uFrPatWidth);
    m = smoothstep(th, th + 0.015, n);
  } else {
    // stripes 斜条纹: wrap around round parts (a whole number of stripes, no seam), lean by twist
    float n = uFrRound > 0.5 ? max(1.0, floor(uFrPatScale + 0.5)) : uFrPatScale;
    float q = vFrS.x * n + vFrS.y * uFrPatTwist * uFrPatScale * 2.0 - uTime * 0.5; // stripes scroll round
    float s = fract(q);
    float w = fwidth(q) * 1.5;
    m = smoothstep(0.0, w, s) * (1.0 - smoothstep(uFrPatWidth - w, uFrPatWidth, s));
  }
  return m * band * uFrPatAmount;
}

void main() {
  vec3 n = normalize(vNormalV);
  vec3 v = normalize(vViewPos);
  float facing = abs(dot(n, v));
  vec3 g = frGrain();

  // 1 + 2: soft gradient, its read position wobbled (flow) and dithered (grain)
  float t = partRaw(vFrS.y, vPiece, normalize(vObjN), vObj, facing);
  t += uFrFlow * (noise3(vObj * uPcScale * 1.3 + vec3(0.0, uTime, uTime * 0.6)) - 0.5);
  t += g.x * uFrGrain * 0.35;
  vec3 col = partColor(t);

  // 4: second layer
  float pm = frPattern(g);
  col = mix(col, uFrPatColor, clamp(pm + g.y * uFrGrain * 0.3 * step(0.01, pm), 0.0, 1.0));

  // 3: edges dissolve into the edge color, with grain so the border is stippled, not a smooth rim
  float rim = 1.0 - facing;
  float e = uFrEdge > 0.0 ? pow(rim, mix(5.0, 0.9, uFrEdge)) : 0.0;
  e = clamp(e * (1.0 + uFrEdge) + g.y * uFrGrain * 0.5 * e, 0.0, 1.0);
  col = mix(col, uFrEdgeColor, e);

  // a little brightness grain on top (film / print)
  col *= 1.0 + g.z * uFrGrain * 0.22;

  float alpha = uFrSoft > 0.0 ? clamp(smoothstep(0.0, uFrSoft, facing) + g.x * uFrGrain * 0.4, 0.0, 1.0) : 1.0;
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

const PATTERN_ID = { none: 0, flecks: 1, stripes: 2 } as const;

export interface FrostPartInfo {
  color: ColorSpec;
  size: number;
  doubleSide?: boolean;
  bounds?: THREE.Sphere;
}

export function makeFrostMaterial(spec: FrostSpec | undefined, part: FrostPartInfo): THREE.ShaderMaterial {
  const f = { ...FROST_DEFAULT, ...spec };
  const soft = f.soft > 0;
  return new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    side: part.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    transparent: soft,
    depthWrite: !soft,
    toneMapped: false, // ramp colors as picked, like Dream
    uniforms: {
      ...partColorUniforms(part.color, part.size, part.bounds),
      uTime: { value: 0 }, uFrHold: { value: 0 },
      uFrRound: { value: part.doubleSide ? 0 : 1 },
      uFrGrain: { value: f.grain },
      uFrGrainPx: { value: f.grainSize },
      uFrEdge: { value: f.edge },
      uFrEdgeColor: { value: new THREE.Color(f.edgeColor) },
      uFrSoft: { value: f.soft },
      uFrFlow: { value: f.flow },
      uFrPat: { value: PATTERN_ID[f.pattern] },
      uFrPatColor: { value: new THREE.Color(f.patColor) },
      uFrPatAmount: { value: f.patAmount },
      uFrPatScale: { value: f.patScale },
      uFrPatWidth: { value: f.patWidth },
      uFrPatTwist: { value: f.patTwist },
      uFrPatFrom: { value: f.patFrom },
      uFrPatTo: { value: f.patTo },
      uFrPatFade: { value: f.patFade },
    },
  });
}
