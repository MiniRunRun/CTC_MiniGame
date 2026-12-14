// Shape materials (owner, 2026-12-12: "all shapes share one material system"; reworked the same day: "the materials
// are boring; match the flowers' variety without clutter, and don't let it look AI-made"). Research behind it: the
// generic "AI render" look is one uniform gloss and too-perfect, too-even detail; real garden materials are specific
// (one real reference each) and take their character from the place. So:
//  · real garden materials, each from one reference: Plaster (limewash), Bronze, Frosted glass, Stone (granite /
//    travertine), Glaze (glazed ceramic), Coral (pumice / coral), Terrazzo;
//  · Echo: a shape can take its colour from one flower in the garden (its Construct colours), muted so it only
//    answers the flowers; Terrazzo's chips come from all the garden's flowers at once;
//  · detail with intent: grain, pits, chips and pooled glaze come from 3D noise on the garden position (no texture
//    files), each tuned to its material, plus a small per-shape difference (seed).
// Weathering (step 2): shapes age with the garden's days from the day they were set (born), and where they age
// follows the place: damp (the soil water map under them, shade on the side away from the sun, the foot) grows moss
// on stone, verdigris on bronze, stains on plaster, moss in coral's pores; sunny tops get lichen; glaze crazes; glass
// gathers grime. All in the shader from the shared WEATHER uniforms (sun direction, wet map) plus the material's age
// step, so materials stay shared. One shared material per (look, colour, age step, picked).
import * as THREE from "three";
import type { PropType } from "./props";

export type ShapeMat = "plaster" | "bronze" | "frosted" | "stone" | "glaze" | "coral" | "terrazzo";
export const SHAPE_MATS: { id: ShapeMat; label: string }[] = [
  { id: "plaster", label: "Plaster" },
  { id: "stone", label: "Stone" },
  { id: "bronze", label: "Bronze" },
  { id: "glaze", label: "Glaze" },
  { id: "frosted", label: "Frosted" },
  { id: "coral", label: "Coral" },
  { id: "terrazzo", label: "Terrazzo" },
];
/** Saved gardens from the first version: their materials as the new ones. */
const LEGACY: Record<string, ShapeMat> = { matte: "plaster", chrome: "bronze", glass: "frosted", iridescent: "glaze", porous: "coral" };
/** A shape's material: its own (old names mapped), or rocks stone and everything else plaster. */
export const lookOf = (mat: string | undefined, type: PropType): ShapeMat =>
  (mat && (LEGACY[mat] ?? (SHAPE_MATS.some((m) => m.id === mat) ? (mat as ShapeMat) : undefined))) || (type === "rock" || type === "scholar" ? "stone" : "plaster");
/** Kept for callers of the first version. */
export const defaultMat = (type: PropType): ShapeMat => lookOf(undefined, type);

/** A flower's colour to echo: the most saturated of its petal (or centre) colours. */
export function echoOf(spec: { parts: Record<string, { color?: { ramp?: string[] } }> }): string {
  const list = [...(spec.parts.petals?.color?.ramp ?? []), ...(spec.parts.center?.color?.ramp ?? [])];
  let best = list[0] ?? "#e8e4dc", sat = -1;
  const hsl = { h: 0, s: 0, l: 0 };
  for (const c of list) { new THREE.Color(c).getHSL(hsl); const v = hsl.s * (1 - Math.abs(hsl.l - 0.55)); if (v > sat) { sat = v; best = c; } }
  return best;
}
/** The echoed colour turned into a material's own: saturation × `s`, lightness moved toward `l`. */
function mute(hex: string, s: number, l: number, toward = 0.5): THREE.Color {
  const c = new THREE.Color(hex), h = { h: 0, s: 0, l: 0 };
  c.getHSL(h);
  return new THREE.Color().setHSL(h.h, h.s * s, h.l + (l - h.l) * toward);
}

// value noise and cells in 3D, 0 – 1
const NOISE = /* glsl */ `
varying vec3 vShapePos;
float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
// nearest cell: x = distance to its centre, y = the cell's own random number
vec2 sCell(vec3 x) {
  vec3 i = floor(x), f = fract(x); float best = 8.0, id = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 o = vec3(float(a), float(b), float(c)), r = o + vec3(sHash(i + o), sHash(i + o + 11.1), sHash(i + o + 23.7)) - f;
    float d = dot(r, r); if (d < best) { best = d; id = sHash(i + o + 5.3); }
  }
  return vec2(sqrt(best), id);
}
// crack network: distance to the nearest cell border (F2 − F1), 0 on a crack
float sCraze(vec3 x) {
  vec3 i = floor(x), f = fract(x); float d1 = 8.0, d2 = 8.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 o = vec3(float(a), float(b), float(c)), r = o + vec3(sHash(i + o), sHash(i + o + 11.1), sHash(i + o + 23.7)) - f;
    float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return sqrt(d2) - sqrt(d1);
}
// angular chips (terrazzo): nearest cell in an L1 metric, so chips have corners; each cell its own size.
// x = how far inside its chip (> 0 inside), y = the chip's random number
vec2 sChip(vec3 x, float fill) {
  vec3 i = floor(x), f = fract(x); float best = 8.0, id = 0.0, rad = 0.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 o = vec3(float(a), float(b), float(c)), r = o + vec3(sHash(i + o), sHash(i + o + 11.1), sHash(i + o + 23.7)) - f;
    float h = sHash(i + o + 5.3);
    r = vec3(r.x + 0.45 * h * r.y, r.y - 0.3 * h * r.z, r.z + 0.35 * h * r.x); // tilt each chip a little
    float d = abs(r.x) + abs(r.y) + abs(r.z);
    if (d < best) { best = d; id = h; rad = fill * (0.6 + 0.6 * sHash(i + o + 9.1)); }
  }
  return vec2(rad - best, id);
}`;

/** Weathering inputs shared by every shape material (one object, so updating it reaches them all): the sun's
 *  direction, the soil wetness map (0 – 1, a FIELD_N grid over the bed) and the bed's half size. */
const WET_N = 64;
export const WEATHER = {
  uSun: { value: new THREE.Vector3(0.5, 0.7, 0.5).normalize() },
  uWet: { value: (() => { const t = new THREE.DataTexture(new Uint8Array(WET_N * WET_N).fill(40), WET_N, WET_N, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })() },
  uHalf: { value: 6 },
};
/** Garden days for a shape to weather fully, and how many visible steps there are on the way. */
export const WEATHER_DAYS = 40;
const AGE_STEPS = 5;
/** A shape's weathering step on `day` (0 – 1 in AGE_STEPS steps). */
export const weatherOf = (born: number | undefined, day: number) => Math.round(Math.max(0, Math.min(1, (day - (born ?? 0)) / WEATHER_DAYS)) * AGE_STEPS) / AGE_STEPS;
/** Fill the shared weather inputs: soil water (painted + what shapes keep; 0 at −10, 1 at +35), sun azimuth in degrees
 *  (as the key light: high, from that side), and the bed's half size. */
export function updateWeather(water: Float32Array, fxWater: Float32Array | null, sunDeg: number, half: number) {
  const d = WEATHER.uWet.value.image.data as Uint8Array;
  for (let k = 0; k < d.length && k < water.length; k++) d[k] = Math.max(0, Math.min(255, ((water[k] + (fxWater ? fxWater[k] : 0) + 10) / 45) * 255));
  WEATHER.uWet.value.needsUpdate = true;
  const a = (sunDeg * Math.PI) / 180;
  WEATHER.uSun.value.set(Math.cos(a) * 5, 7, Math.sin(a) * 5).normalize();
  WEATHER.uHalf.value = half;
}

// What each material does as it ages (`A` age 0 – 1, `damp` 0 – 1, `up` how much the face looks up, `sunny` faces the
// sun, `foot` near the ground). Runs before emission and lighting, so it can change colour, roughness and metalness.
const WEATHERING: Record<ShapeMat, string> = {
  plaster: `
 float streak = smoothstep(0.55, 0.85, sNoise(vec3(wp.x * 9.0, wp.y * 0.7, wp.z * 9.0))) * (0.35 + 0.65 * damp);
 float algae = foot * damp * smoothstep(0.3, 0.8, sNoise(wp * 5.0) + 0.3);
 diffuseColor.rgb *= 1.0 - A * (0.22 * streak + 0.18 * foot * (0.4 + damp));
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.55, 0.38), A * 0.45 * algae);`,
  stone: `
 float mv = 0.45 * damp + 0.35 * max(up, 0.0) + 0.5 * sNoise(wp * 6.0) + 0.2 * sNoise(wp * 23.0);
 float moss = smoothstep(1.25 - 0.42 * A, 1.33 - 0.42 * A, mv) * step(0.01, A);
 vec3 mossCol = mix(vec3(0.33, 0.40, 0.18), vec3(0.50, 0.55, 0.26), sNoise(wp * 31.0));
 vec2 lc = sCell(wp * 11.0);
 float lichen = smoothstep(0.34, 0.24, lc.x) * step(1.0 - 0.4 * A, lc.y) * smoothstep(-0.1, 0.5, sunny) * (1.0 - moss);
 diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.86, 0.84, 0.68), vec3(0.78, 0.82, 0.78), fract(lc.y * 9.0)), lichen * 0.85);
 diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, moss);
 roughnessFactor = mix(roughnessFactor, 1.0, moss);`,
  bronze: `
 float pv = 0.4 * damp + 0.35 * sNoise(wp * 5.0) + 0.25 * sNoise(wp * 19.0) + 0.15 * max(up, 0.0)
          + 0.25 * smoothstep(0.6, 0.9, sNoise(vec3(wp.x * 14.0, wp.y * 1.2, wp.z * 14.0)));
 float pat = smoothstep(1.14 - 0.42 * A, 1.24 - 0.42 * A, pv) * step(0.01, A);
 vec3 patCol = mix(vec3(0.27, 0.55, 0.45), vec3(0.50, 0.74, 0.64), sNoise(wp * 27.0));
 diffuseColor.rgb *= 1.0 - 0.32 * A; // the metal itself browns
 diffuseColor.rgb = mix(diffuseColor.rgb, patCol, pat);
 metalnessFactor = mix(metalnessFactor, 0.0, pat);
 roughnessFactor = mix(roughnessFactor, 0.9, pat);`,
  glaze: `
 diffuseColor.rgb *= 1.0 - A * (0.45 * craze * (0.5 + damp) + 0.15 * foot * damp); // dirt works into the crackle`,
  frosted: `
 float grime = A * (0.55 * foot + 0.3 * max(up, 0.0)) * (0.55 + 0.45 * sNoise(wp * 8.0))
             + A * 0.25 * smoothstep(0.6, 0.9, sNoise(vec3(wp.x * 12.0, wp.y * 0.8, wp.z * 12.0)));
 diffuseColor.rgb *= 1.0 - 0.45 * grime;
 roughnessFactor = min(1.0, roughnessFactor + 0.4 * grime);`,
  coral: `
 float holes = max(smoothstep(0.66, 0.74, sNoise(wp * 16.0)), 0.8 * smoothstep(0.7, 0.78, sNoise(wp * 41.0 + 7.3)));
 float cm = holes * smoothstep(0.15, 0.6, A * (0.4 + damp))
          + smoothstep(1.4 - 0.45 * A, 1.5 - 0.45 * A, 0.75 * damp + 0.5 * sNoise(wp * 9.0) + 0.2 * max(up, 0.0)) * step(0.01, A);
 diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.34, 0.45, 0.20), vec3(0.52, 0.60, 0.30), sNoise(wp * 33.0)), clamp(cm, 0.0, 1.0));`,
  terrazzo: `
 diffuseColor.rgb *= 1.0 - A * 0.16 * foot * (0.5 + damp);
 roughnessFactor = min(1.0, roughnessFactor + 0.35 * A);`,
};

/** Adds weathering to a built material (after its own detail): world normal, wetness and the age step `age`. */
function weather(m: THREE.Material, look: ShapeMat, age: number) {
  if (age <= 0) return m;
  const prior = m.onBeforeCompile.bind(m), priorKey = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prior(sh, r);
    Object.assign(sh.uniforms, WEATHER, { uAge: { value: age } });
    if (!sh.vertexShader.includes("vShapePos"))
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vShapePos;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShapePos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    if (!sh.fragmentShader.includes("sNoise")) sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${NOISE}`);
    if (!sh.vertexShader.includes("vShapeN")) {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vShapeN;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvShapeN = normalize(mat3(modelMatrix) * objectNormal);");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vShapeN;");
    }
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uSun; uniform sampler2D uWet; uniform float uHalf; uniform float uAge;")
      .replace("#include <emissivemap_fragment>", `{
 vec3 wp = vShapePos, wn = normalize(vShapeN);
 float A = uAge, up = wn.y, sunny = dot(wn, uSun);
 float wet = texture2D(uWet, (wp.xz + uHalf) / (2.0 * uHalf)).r;
 float foot = 1.0 - smoothstep(0.0, 0.45, wp.y);
 float damp = clamp(0.75 * wet + 0.3 * smoothstep(0.15, -0.5, sunny) + 0.2 * foot, 0.0, 1.0);
 ${WEATHERING[look]}
}
#include <emissivemap_fragment>`);
  };
  m.customProgramCacheKey = () => `${priorKey()}-w${age}`;
  return m;
}

/** Shader detail on a standard / physical material: `color` changes diffuseColor, `rough` roughnessFactor, `end`
 *  runs last on gl_FragColor (normal and geometryViewDir are there). Uniforms are added from `uniforms`. */
function detail<T extends THREE.MeshStandardMaterial>(m: T, key: string, parts: { color?: string; rough?: string; lights?: string; end?: string; uniforms?: Record<string, THREE.IUniform>; head?: string }) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, parts.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShapePos; varying vec3 vShapeN;")
      .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nvShapeN = normalize(mat3(modelMatrix) * objectNormal);")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShapePos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}\nvarying vec3 vShapeN;\n${parts.head ?? ""}`)
      .replace("#include <lights_fragment_begin>", `${parts.lights ?? ""}\n#include <lights_fragment_begin>`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${parts.color ?? ""}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${parts.rough ?? ""}`)
      .replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${parts.end ?? ""}`);
  };
  m.customProgramCacheKey = () => `shape-${key}`;
  return m;
}

function build(look: ShapeMat, tint: string | null, stoneColours: boolean, palette: string[]): THREE.Material {
  switch (look) {
    case "plaster": {
      // limewash: chalky white (or a pale wash of the echoed colour), soft brush clouding, very matte
      const c = tint ? mute(tint, 0.55, 0.82, 0.6) : new THREE.Color("#f3f0ea");
      return detail(new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, metalness: 0 }), "plaster", {
        color: "float pw = sNoise(vShapePos * vec3(1.6, 5.0, 1.6)) * 0.6 + sNoise(vShapePos * 14.0) * 0.4;\n diffuseColor.rgb *= 0.93 + 0.09 * pw;",
      });
    }
    case "bronze": {
      // cast bronze: warm metal, satin not mirror, uneven (darker in hollows of the noise, rubbed bright elsewhere);
      // an echo tints the patina it starts with very faintly
      const c = new THREE.Color("#a87b4f");
      if (tint) c.lerp(mute(tint, 0.4, 0.45), 0.12);
      return detail(new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 1, envMapIntensity: 1.1 }), "bronze", {
        color: "float bz = sNoise(vShapePos * 6.0) * 0.6 + sNoise(vShapePos * 25.0) * 0.4;\n diffuseColor.rgb *= 0.78 + 0.32 * bz;",
        rough: "roughnessFactor = clamp(roughnessFactor + 0.25 * (sNoise(vShapePos * 9.0) - 0.5), 0.12, 0.8);",
      });
    }
    case "frosted": {
      // sandblasted glass: lets light through but blurs what is behind; an echo gives it a faint coloured body
      const c = tint ? mute(tint, 0.55, 0.8, 0.5) : new THREE.Color("#eef4f8");
      return new THREE.MeshPhysicalMaterial({ color: tint ? mute(tint, 0.3, 0.93, 0.75) : "#ffffff", roughness: 0.3, metalness: 0, transmission: 1, thickness: 0.3, ior: 1.5, attenuationColor: c, attenuationDistance: 0.45, envMapIntensity: 1.0 });
    }
    case "stone": {
      // granite / travertine: flat facets, speckle, broad mottling and dark flecks; rocks keep their facet colours
      const c = stoneColours ? new THREE.Color("#ffffff") : new THREE.Color("#e2dfd8");
      if (tint) c.lerp(mute(tint, 0.25, 0.8), 0.12);
      return detail(new THREE.MeshStandardMaterial({ color: c, vertexColors: stoneColours, roughness: 0.88, metalness: 0, flatShading: true }), `stone-${stoneColours}`, {
        color: "float sg = sNoise(vShapePos * 22.0) * 0.55 + sNoise(vShapePos * 70.0) * 0.45; float sm = sNoise(vShapePos * 2.5);\n float fleck = smoothstep(0.78, 0.86, sNoise(vShapePos * 55.0 + 3.1));\n diffuseColor.rgb *= 0.72 + 0.28 * sg + 0.16 * (sm - 0.5); diffuseColor.rgb *= 1.0 - 0.35 * fleck;",
        rough: "roughnessFactor = clamp(roughnessFactor + 0.1 * (sNoise(vShapePos * 40.0) - 0.5), 0.0, 1.0);",
      });
    }
    case "glaze": {
      // glazed ceramic: the echoed colour as a glossy glaze that pools darker and deeper where the surface turns away
      // (edges, the foot), thinner and paler on the faces; a little uneven, as a hand-dipped glaze is
      const c = tint ? mute(tint, 0.75, 0.55, 0.35) : new THREE.Color("#9fb7b0"); // celadon when nothing is echoed
      // Step 3 details from pottery: the glaze runs down while firing, so it is thicker and deeper just above a wavy
      // drip line, and the foot below it is bare, rough unglazed clay; a crackle (craze) network of fine lines, two
      // sizes, faint when new (dirt darkens it as it weathers)
      return detail(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }), "glaze", {
        color: `float gz = sNoise(vShapePos * 4.0);
 diffuseColor.rgb *= 0.92 + 0.12 * gz;
 float dripLine = 0.07 + 0.07 * sNoise(vec3(vShapePos.x * 8.0, 0.0, vShapePos.z * 8.0)) + 0.03 * sNoise(vShapePos * 23.0);
 float bare = 1.0 - smoothstep(dripLine - 0.008, dripLine + 0.008, vShapePos.y);
 float thick = smoothstep(dripLine + 0.22, dripLine + 0.01, vShapePos.y) * (1.0 - bare);
 diffuseColor.rgb = mix(diffuseColor.rgb, pow(diffuseColor.rgb, vec3(1.35)) * 0.92, thick); // pooled: deeper, darker
 float craze = max(1.0 - smoothstep(0.0, 0.045, sCraze(vShapePos * 5.5)), 0.6 * (1.0 - smoothstep(0.0, 0.035, sCraze(vShapePos * 14.0 + 2.0)))) * (1.0 - bare);
 diffuseColor.rgb *= 1.0 - 0.13 * craze;
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.64, 0.50) * (0.9 + 0.15 * sNoise(vShapePos * 60.0)), bare);`,
        rough: "roughnessFactor = mix(roughnessFactor, 0.92, bare);",
        lights: "#ifdef USE_CLEARCOAT\n material.clearcoat *= 1.0 - bare;\n#endif",
        end: "float pool = pow(1.0 - abs(dot(normalize(normal), normalize(geometryViewDir))), 2.0);\n gl_FragColor.rgb *= 1.0 - 0.38 * pool;",
      });
    }
    case "coral": {
      // pumice / coral: warm, open-pored, very matte; an echo warms the pores' rims
      const c = tint ? new THREE.Color("#eee6d6").lerp(mute(tint, 0.4, 0.82), 0.25) : new THREE.Color("#eee6d6");
      return detail(new THREE.MeshStandardMaterial({ color: c, roughness: 1, metalness: 0 }), "coral", {
        color: "float pa = sNoise(vShapePos * 16.0), pb = sNoise(vShapePos * 41.0 + 7.3);\n float pit = max(smoothstep(0.66, 0.74, pa), smoothstep(0.7, 0.78, pb) * 0.8);\n diffuseColor.rgb *= 1.0 - 0.5 * pit; diffuseColor.rgb *= 0.94 + 0.06 * sNoise(vShapePos * 6.0);",
      });
    }
    case "terrazzo": {
      // terrazzo (step 3): polished cement with angular chips in three sizes: a few big ones (mostly the colours of
      // the garden's own flowers, muted), many middle ones (about a third flower colours, the rest white marble,
      // grey, charcoal and warm stone) and fine sand speckle; chips have corners and their own sizes
      const cols = (palette.length ? palette : ["#c9b8a6", "#9fb0b8", "#d8c6b4"]).slice(0, 4).map((h) => mute(h, 0.6, 0.6, 0.35));
      while (cols.length < 4) cols.push(cols[cols.length % Math.max(1, cols.length)].clone());
      return detail(new THREE.MeshStandardMaterial({ color: "#efebe4", roughness: 0.3, metalness: 0 }), "terrazzo", {
        uniforms: { uChip: { value: cols } },
        head: `uniform vec3 uChip[4];
vec3 tzStone(float h) { return h < 0.35 ? vec3(0.94, 0.93, 0.9) : h < 0.6 ? vec3(0.62, 0.62, 0.6) : h < 0.78 ? vec3(0.83, 0.75, 0.64) : vec3(0.27, 0.27, 0.28); }`,
        color: `vec3 tp = vShapePos;
 diffuseColor.rgb *= 0.97 + 0.05 * sNoise(tp * 3.0);
 vec2 cs = sChip(tp * 40.0 + 1.7, 0.4); // sand
 diffuseColor.rgb = mix(diffuseColor.rgb, tzStone(fract(cs.y * 5.0)), smoothstep(0.0, 0.03, cs.x) * step(0.45, cs.y) * 0.8);
 vec2 cm = sChip(tp * 11.0, 0.6);
 vec3 mCol = cm.y < 0.33 ? uChip[int(floor(cm.y * 12.0)) % 4] : tzStone(fract(cm.y * 7.3));
 diffuseColor.rgb = mix(diffuseColor.rgb, mCol, smoothstep(0.0, 0.025, cm.x) * step(0.22, fract(cm.y * 3.7)));
 vec2 cb = sChip(tp * 4.5 + 4.0, 0.62);
 vec3 bCol = cb.y < 0.7 ? uChip[int(floor(cb.y * 37.0)) % 4] : tzStone(fract(cb.y * 3.1));
 diffuseColor.rgb = mix(diffuseColor.rgb, bCol, smoothstep(0.0, 0.02, cb.x) * step(0.45, fract(cb.y * 5.9)));`,
      });
    }
  }
}

const CACHE = new Map<string, THREE.Material>();
/** The shared material for this look and echoed colour; `stoneColours` when the geometry carries facet colours (a
 *  rock); `palette` the garden's flower colours (Terrazzo); `picked` adds the green glow of the picked shape. */
export function shapeMaterial(look: ShapeMat, tint: string | null, stoneColours: boolean, picked: boolean, palette: string[] = [], age = 0): THREE.Material {
  const sc = look === "stone" && stoneColours;
  const key = `${look}|${tint ?? ""}|${sc}|${picked}|${look === "terrazzo" ? palette.slice(0, 4).join(",") : ""}|${age}`;
  let m = CACHE.get(key);
  if (!m) {
    if (CACHE.size > 300) { for (const v of CACHE.values()) v.dispose(); CACHE.clear(); } // many echoes tried
    m = weather(build(look, tint, sc, palette), look, age);
    if (picked) { const e = m as THREE.MeshStandardMaterial; e.emissive = new THREE.Color("#2bff5e"); e.emissiveIntensity = 0.25; }
    CACHE.set(key, m);
  }
  return m;
}
