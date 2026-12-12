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
// Weathering (moss, patina, stains by sun, water and time) is step 2. One shared material per (look, colour, picked).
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
  (mat && (LEGACY[mat] ?? (SHAPE_MATS.some((m) => m.id === mat) ? (mat as ShapeMat) : undefined))) || (type === "rock" ? "stone" : "plaster");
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
}`;

/** Shader detail on a standard / physical material: `color` changes diffuseColor, `rough` roughnessFactor, `end`
 *  runs last on gl_FragColor (normal and geometryViewDir are there). Uniforms are added from `uniforms`. */
function detail<T extends THREE.MeshStandardMaterial>(m: T, key: string, parts: { color?: string; rough?: string; end?: string; uniforms?: Record<string, THREE.IUniform>; head?: string }) {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, parts.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShapePos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShapePos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}\n${parts.head ?? ""}`)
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
      return detail(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 }), "glaze", {
        color: "float gz = sNoise(vShapePos * 4.0);\n diffuseColor.rgb *= 0.92 + 0.12 * gz;",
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
      // terrazzo: pale cement with chips; most chips grey and white stone, about a third in the colours of the
      // garden's own flowers (muted), so the floor quietly gathers the whole garden
      const cols = (palette.length ? palette : ["#c9b8a6", "#9fb0b8", "#d8c6b4"]).slice(0, 4).map((h) => mute(h, 0.6, 0.6, 0.35));
      while (cols.length < 4) cols.push(cols[cols.length % Math.max(1, cols.length)].clone());
      return detail(new THREE.MeshStandardMaterial({ color: "#f1eee8", roughness: 0.55, metalness: 0 }), "terrazzo", {
        uniforms: { uChip: { value: cols } },
        head: "uniform vec3 uChip[4];",
        color: `vec2 tc = sCell(vShapePos * 26.0); vec2 tb = sCell(vShapePos * 9.0 + 4.0);
 float chip = smoothstep(0.42, 0.36, tc.x), big = smoothstep(0.38, 0.33, tb.x) * step(0.82, tb.y);
 vec3 chipCol = tc.y < 0.33 ? uChip[int(floor(tc.y * 12.0)) % 4] : mix(vec3(0.55), vec3(0.92), fract(tc.y * 7.0));
 vec3 bigCol = uChip[int(floor(tb.y * 37.0)) % 4];
 diffuseColor.rgb = mix(diffuseColor.rgb, chipCol, chip * step(0.35, fract(tc.y * 3.7)));
 diffuseColor.rgb = mix(diffuseColor.rgb, bigCol, big);`,
      });
    }
  }
}

const CACHE = new Map<string, THREE.Material>();
/** The shared material for this look and echoed colour; `stoneColours` when the geometry carries facet colours (a
 *  rock); `palette` the garden's flower colours (Terrazzo); `picked` adds the green glow of the picked shape. */
export function shapeMaterial(look: ShapeMat, tint: string | null, stoneColours: boolean, picked: boolean, palette: string[] = []): THREE.Material {
  const sc = look === "stone" && stoneColours;
  const key = `${look}|${tint ?? ""}|${sc}|${picked}|${look === "terrazzo" ? palette.slice(0, 4).join(",") : ""}`;
  let m = CACHE.get(key);
  if (!m) {
    if (CACHE.size > 120) { for (const v of CACHE.values()) v.dispose(); CACHE.clear(); } // many echoes tried
    m = build(look, tint, sc, palette);
    if (picked) { const e = m as THREE.MeshStandardMaterial; e.emissive = new THREE.Color("#2bff5e"); e.emissiveIntensity = 0.25; }
    CACHE.set(key, m);
  }
  return m;
}
