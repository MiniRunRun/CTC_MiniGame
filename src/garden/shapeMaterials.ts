// Shape materials (owner, 2026-12-12: "all shapes share one material system"): Matte, Chrome, Glass, Stone,
// Iridescent, Porous, any of them on any shape. Built on three's standard / physical materials (research: chrome =
// metalness 1 and near-zero roughness reflecting the scene's environment; glass = physical transmission with an IOR
// of about 1.45; iridescence = thin-film interference, MeshPhysicalMaterial.iridescence; stone and porous = rough
// dielectrics, their grain and pits made in the shader from 3D noise on the garden position, so no texture files).
// One shared material per (look, has stone colours, picked); never dispose them.
import * as THREE from "three";
import type { PropType } from "./props";

export type ShapeMat = "matte" | "chrome" | "glass" | "stone" | "iridescent" | "porous";
export const SHAPE_MATS: { id: ShapeMat; label: string }[] = [
  { id: "matte", label: "Matte" },
  { id: "chrome", label: "Chrome" },
  { id: "glass", label: "Glass" },
  { id: "stone", label: "Stone" },
  { id: "iridescent", label: "Iridescent" },
  { id: "porous", label: "Porous" },
];
/** A shape's material when none was chosen: rocks are stone, everything else matte. */
export const defaultMat = (type: PropType): ShapeMat => (type === "rock" ? "stone" : "matte");

// value noise in 3D (hash of the lattice, smoothly blended), 0 – 1
const NOISE = /* glsl */ `
varying vec3 vShapePos;
float sHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sHash(i), sHash(i + vec3(1,0,0)), f.x), mix(sHash(i + vec3(0,1,0)), sHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(sHash(i + vec3(0,0,1)), sHash(i + vec3(1,0,1)), f.x), mix(sHash(i + vec3(0,1,1)), sHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}`;

/** Adds grain made from noise to a standard material: `color` changes its colour, `rough` its roughness. */
function grain(m: THREE.MeshStandardMaterial, key: string, color: string, rough = "") {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShapePos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShapePos = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${color}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${rough}`);
  };
  m.customProgramCacheKey = () => `shape-${key}`;
  return m;
}

function build(look: ShapeMat, stoneColours: boolean): THREE.Material {
  switch (look) {
    case "matte":
      return new THREE.MeshStandardMaterial({ color: "#f5f4f1", roughness: 0.8, metalness: 0 });
    case "chrome":
      // a mirror: the whole colour comes from what it reflects (the scene's environment and the garden)
      return new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.05, metalness: 1, envMapIntensity: 1.2 });
    case "glass":
      // clear, a faint cool tint where it is thick, bending what is behind it
      return new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.02, metalness: 0, transmission: 1, thickness: 0.6, ior: 1.5, attenuationColor: new THREE.Color("#cfe6ff"), attenuationDistance: 1.2, specularIntensity: 1, envMapIntensity: 1.3 });
    case "iridescent":
    {
      // thin-film colour (physical iridescence), plus a stylised shift of hue with the viewing angle so the rainbow
      // reads on the white scene (soap bubble, beetle shell, oil on water)
      const m = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.12, metalness: 0.2, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessRange: [150, 650], clearcoat: 1, clearcoatRoughness: 0.05 });
      m.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>
  float irFr = 1.0 - abs(dot(normalize(normal), normalize(geometryViewDir)));
  vec3 irBow = 0.5 + 0.5 * cos(6.2831 * (irFr * 1.3 + vec3(0.0, 0.33, 0.67)));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.55 + irBow * 0.6, 0.3 + 0.55 * irFr);`);
      };
      m.customProgramCacheKey = () => "shape-iridescent";
      return m;
    }
    case "stone":
      // faceted, rough, a fine speckle and a broader mottling; on a rock its own facet colours too
      return grain(new THREE.MeshStandardMaterial({ color: stoneColours ? "#ffffff" : "#e2dfd8", vertexColors: stoneColours, roughness: 0.88, metalness: 0, flatShading: true }),
        `stone-${stoneColours}`,
        "float sg = sNoise(vShapePos * 22.0) * 0.55 + sNoise(vShapePos * 70.0) * 0.45; float sm = sNoise(vShapePos * 2.5);\n float fleck = smoothstep(0.78, 0.86, sNoise(vShapePos * 55.0 + 3.1));\n diffuseColor.rgb *= 0.72 + 0.28 * sg + 0.16 * (sm - 0.5); diffuseColor.rgb *= 1.0 - 0.35 * fleck; diffuseColor.rgb *= vec3(1.0, 0.985, 0.96);",
        "roughnessFactor = clamp(roughnessFactor + 0.1 * (sNoise(vShapePos * 40.0) - 0.5), 0.0, 1.0);");
    case "porous":
      // warm, organic, full of small pits (darker and duller inside), like pumice, coral or dried sponge
      return grain(new THREE.MeshStandardMaterial({ color: "#ebe3d4", roughness: 1, metalness: 0 }),
        "porous",
        "float pa = sNoise(vShapePos * 16.0), pb = sNoise(vShapePos * 41.0 + 7.3);\n float pit = max(smoothstep(0.66, 0.74, pa), smoothstep(0.7, 0.78, pb) * 0.8);\n diffuseColor.rgb *= 1.0 - 0.5 * pit; diffuseColor.rgb *= 0.94 + 0.06 * sNoise(vShapePos * 6.0);",
        "");
  }
}

const CACHE = new Map<string, THREE.Material>();
/** The shared material for this look; `stoneColours` when the geometry carries facet colours (a rock); `picked`
 *  adds the green glow of the picked shape. */
export function shapeMaterial(look: ShapeMat, stoneColours: boolean, picked: boolean): THREE.Material {
  const sc = look === "stone" && stoneColours;
  const key = `${look}|${sc}|${picked}`;
  let m = CACHE.get(key);
  if (!m) {
    m = build(look, sc);
    if (picked) { const e = m as THREE.MeshStandardMaterial; e.emissive = new THREE.Color("#2bff5e"); e.emissiveIntensity = 0.25; }
    CACHE.set(key, m);
  }
  return m;
}
