// Flower center grows with the flower 花心随开花生长 (plant/center.ts, plant/centerForm.ts). Tips swell last; the
// plant's care decides how much of the center it brings out.
// In the bud the filaments are short and gathered upright over the middle; as the flower opens each one lengthens
// and spreads out to its designed place, not all at once (each filament has its own start, from aFil). Open, every
// filament sways a little on its own, more toward its tip; when the flower wilts they droop.
// Per vertex (center.ts): aRoot.xyz = where its filament stands (the body's own vertices are their own root, so the body
// stays put), aAlong = 0 at the filament's base → 1 at its tip, aRoot.w = the filament's seed. Per copy (the flower's
// head): aBloom = the flower's openness (plant/assemble.ts), aWither. At aBloom = 1 and still air the center is
// exactly as designed.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";
import { ALONG } from "./glsl";

const HEAD = /* glsl */ `
attribute vec4 aRoot; // xyz = where the filament stands, w = its seed (aFil)
#define aFil aRoot.w
${ALONG}
#if defined(USE_INSTANCING) && !defined(ATTR_WITHER)
#define ATTR_WITHER
attribute float aWither;
#endif
#if defined(USE_INSTANCING) && !defined(ATTR_GONE)
#define ATTR_GONE
attribute float aGone;
#endif
#if defined(USE_INSTANCING) && !defined(ATTR_BLOOM)
#define ATTR_BLOOM
attribute float aBloom;
#endif
uniform float uCgTime;
uniform float uCgSway;
float cgHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
#ifdef CG_TIP
attribute vec4 aTip; // tips only: xyz = the point the tip swells from, w = 2 (declared only for the tips' material:
                     // an unused-but-read attribute still takes one of WebGL's 16 slots)
#endif
// A point of a filament moved to where it is now; g = how far its filament has grown (−1: it never comes out).
vec3 cgPoint(vec3 p, out float g) {
#ifdef USE_INSTANCING
  // heads in the garden carry the plant's care (vigor) packed over the openness: aBloom = open + 2·step
  float q = aBloom >= 2.0 ? floor(aBloom / 2.0) : 0.0;
  float open = clamp(aBloom - 2.0 * q, 0.0, 1.0);
  float care = q > 0.0 ? q * 0.2 : 1.0;
  float wilt = clamp(aWither, 0.0, 1.0);
  float seed = floor(aGone);
#else
  float open = 1.0, care = 1.0, wilt = 0.0, seed = 0.0;
#endif
  // Not every flower brings out its whole center (owner, 2026-12-12): each flower's seed says how many of its
  // filaments ever come out (keep) and how far they get (reach; each filament a little different). A few flowers
  // show almost none, most show most of it. Seed 0 (no copy seed: previews) = as designed.
  float keep = 1.0, reach = 1.0;
  if (seed > 0.0) {
    float h1 = cgHash(seed), h2 = cgHash(seed + 17.0), h3 = cgHash(seed + 41.0);
    keep = h1 < 0.15 ? h1 * 1.3 : mix(0.5, 1.0, h2);
    reach = mix(0.5, 1.0, h3) * mix(0.75, 1.0, cgHash(aFil * 97.0 + seed));
  }
  // Care: a poorly kept plant brings out fewer and shorter filaments, a well kept one more and longer ones.
  float poor = clamp((care - 0.45) / 0.55, 0.0, 1.0), rich = clamp((care - 1.0) / 0.6, 0.0, 1.0);
  keep = min(1.0, keep * mix(0.4, 1.0, poor) + 0.3 * rich * (1.0 - keep));
  reach = min(1.1, reach * mix(0.7, 1.0, poor) * (1.0 + 0.1 * rich));
  g = 1.0;
  vec3 d = p - aRoot.xyz;
  float len = length(d);
  if (len < 1e-6) return p;
  if (cgHash(aFil * 53.0 + seed * 0.37) > keep) { g = -1.0; return aRoot.xyz; } // this one never comes out
  // growth: each filament starts at its own time (later ones catch up by full bloom)
  g = smoothstep(0.0, 1.0, clamp(open * 1.3 - aFil * 0.3, 0.0, 1.0)) * reach;
  float s = mix(0.2, 1.0, g);            // length
  float wide = mix(0.3, 1.0, g * g);     // spread: gathered upright until late
  vec3 root = vec3(aRoot.x * mix(0.55, 1.0, g), aRoot.y, aRoot.z * mix(0.55, 1.0, g));
  d = vec3(d.x * s * wide, d.y * s, d.z * s * wide);
  float a2 = aAlong * aAlong;
  // wilting: they droop from the tip
  d.y -= wilt * len * a2 * 0.7;
  d.xz *= 1.0 + wilt * 0.25 * a2;
  // sway: every filament on its own, more toward the tip, fading in as it opens
  float ph = aFil * 43.0;
  float amp = uCgSway * len * a2 * 0.06 * g;
  d += amp * vec3(sin(uCgTime * 1.7 + ph) + 0.4 * sin(uCgTime * 3.1 + ph * 1.9), 0.0, cos(uCgTime * 1.3 + ph * 1.3) + 0.4 * sin(uCgTime * 2.7 + ph * 0.7));
  return root + d;
}
vec3 cgMove(vec3 p) {
  float g;
#ifdef CG_TIP
  if (aTip.w > 1.5) {
    // a tip rides on its filament's end and swells last, once the filament is nearly out (anthers, droplets)
    vec3 a = cgPoint(aTip.xyz, g);
    if (g < 0.0) return aRoot.xyz;
    return a + (p - aTip.xyz) * mix(0.12, 1.0, smoothstep(0.55, 1.0, g));
  }
#endif
  return cgPoint(p, g);
}
`;

/** Grows / sways / droops a flower center material. Its geometry must carry aRoot / aAlong / aFil (center.ts).
 *  `time` shares one clock between a material and its shadow. */
export function applyCenterGrow(material: THREE.Material, sway = 1, time?: { value: number }, tip = false) {
  if (!canWither(material) && !(material instanceof THREE.MeshDepthMaterial)) return;
  const t = (material.userData.centerTime ??= time ?? { value: 0 }) as { value: number };
  const amt = { value: sway };
  patchShader(material, tip ? "centerGrowTip" : "centerGrow", (shader) => {
    shader.uniforms.uCgTime = t;
    shader.uniforms.uCgSway = amt;
    shader.vertexShader = ((tip ? "#define CG_TIP\n" : "") + HEAD + shader.vertexShader).replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = cgMove(transformed);");
  });
}

/** A center part's materials, and its shadow (made here if it has none, so the bud casts a bud's shadow). */
export function applyCenterGrowAll(pm: { material: THREE.Material; mix: THREE.Material | null; disposables: { dispose: () => void }[] }, tip = false) {
  applyCenterGrow(pm.material, 1, undefined, tip);
  const time = pm.material.userData.centerTime as { value: number } | undefined;
  if (!time) return;
  if (pm.mix) applyCenterGrow(pm.mix, 1, time, tip);
  let depth = pm.material.userData.dsDepth as THREE.Material | undefined;
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: pm.material.side });
    pm.material.userData.dsDepth = depth;
    pm.disposables.push(depth);
  }
  applyCenterGrow(depth, 1, time, tip);
}

/** The tips' own surface over the part's Styling (CenterForm.tipLook): glass droplets on matte stalks and the like. */
export function applyTipLook(material: THREE.Material, look: string) {
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  const m = material;
  switch (look) {
    case "glass": m.transparent = true; m.opacity = 0.42; m.roughness = 0.03; m.metalness = 0; m.envMapIntensity = 1.8; m.depthWrite = false; break;
    case "pearl": m.roughness = 0.22; m.metalness = 0.3; m.color.lerp(new THREE.Color("#ffffff"), 0.35); m.emissive.copy(m.color).multiplyScalar(0.08); break;
    case "gloss": m.roughness = 0.08; m.metalness = 0.1; break;
    case "velvet": m.roughness = 1; m.metalness = 0; m.color.multiplyScalar(0.8); break;
    case "matte": m.roughness = 0.95; m.metalness = 0; break;
  }
  m.needsUpdate = true;
}
