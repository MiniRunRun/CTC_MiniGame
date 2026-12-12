// Garden batching, shader side (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md C: fewer draw calls). In the garden,
// every copy of a part (petals, leaves, sepals …) of every plant of one kind is drawn by ONE InstancedMesh
// (scene/gardenBatch.ts). Plants of a kind share their materials then, so the few things that differ per plant
// travel per copy instead of as uniforms:
// A shader may read only 16 vertex attributes, so per-plant data lives in a small float texture (uBkPlants, one
// row per plant: 4 texels of matrix columns, then rate / offset / dissolve / look fade, then the plant's wind) and each
// copy carries its row (iSl):
//   matrix     the plant's place, turn, size and breeze lean: stands in for three's modelMatrix, modelViewMatrix
//              and normalMatrix, so every layer keeps working in the plant's own space as before
//   clock      rate, offset: every animation / pattern / flow clock of the material is "time × a constant"
//              (partMaterial.ts tickMaterials), so the batch ticks the materials at time 1 (the uniform then holds
//              the constant) and each copy multiplies it by its own plant's time
//   dissolve   the plant's scatter-death dissolve (uDsAll, dissolve.ts)
//   wind       the plant's local wind, amount and direction (uWdAmt, uWdDir, animation.ts): painted wind differs from
//              plant to plant, and as a uniform it gave every plant its own materials, so nothing batched (2026-12-12)
// The per-copy states aWither / aUnfold / aBloom / aGone come packed in one attribute (iCp) for the same reason.
// The patch runs after every other patch: it renames those uniforms to <name>_k, declares a plain variable with
// the old name and sets it at the start of main(), in the vertex shader and (through varyings) the fragment shader.
import type * as THREE from "three";
import { patchShader } from "./shaderPatch";
import { patchFadeShader } from "./fade";

const VERT_HEAD = /* glsl */ `
attribute float iSl;
attribute vec4 iCp;
uniform sampler2D uBkPlants;
uniform float uBT;
varying float vbT;
varying float vbDs;
varying float vbFd;
float bkT;
mat4 bkModel;
mat4 bkModelView;
mat3 bkNormal;
mat4 bkRealModel() { return modelMatrix; }
#define modelMatrix bkModel
#define modelViewMatrix bkModelView
#define normalMatrix bkNormal
`;

const FRAG_HEAD = /* glsl */ `
varying float vbT;
varying float vbDs;
varying float vbFd;
`;

const DECL = /uniform\s+((?:(?:lowp|mediump|highp)\s+)?float)\s+([^;]+);/g;

/** Renames the listed float uniforms' declarations to <name>_k and declares a plain <name> beside them. */
function redeclare(src: string, names: Set<string>): { src: string; found: string[] } {
  const found: string[] = [];
  const out = src.replace(DECL, (m, type: string, list: string) => {
    const parts = list.split(",").map((s) => s.trim());
    const hit = parts.filter((n) => names.has(n));
    if (hit.length === 0) return m;
    found.push(...hit);
    return `uniform ${type} ${parts.map((n) => (names.has(n) ? `${n}_k` : n)).join(", ")};\nfloat ${hit.join(", ")};`;
  });
  return { src: out, found };
}

const MAIN = /void\s+main\s*\(\s*\)\s*\{/;
const STATE = { aWither: "x", aUnfold: "y", aBloom: "z", aGone: "w" } as Record<string, string>;
const STATE_DECL = /attribute\s+float\s+(aWither|aUnfold|aBloom|aGone)\s*;/g;

function patchOne(material: THREE.Material, times: Set<object>, dissolve: object | undefined, globalTime: { value: number }, plants: { value: unknown }) {
  if (material.userData.gardenBatched) return;
  material.userData.gardenBatched = true;
  patchShader(material, "garden-batch", (shader) => {
    shader.uniforms.uBT = globalTime;
    shader.uniforms.uBkPlants = plants;
    const timeNames = new Set<string>(), dsNames = new Set<string>();
    for (const [n, o] of Object.entries(shader.uniforms)) {
      if (times.has(o)) timeNames.add(n);
      else if (dissolve && o === dissolve) dsNames.add(n);
    }
    for (const n of [...timeNames, ...dsNames]) shader.uniforms[`${n}_k`] = shader.uniforms[n];
    const all = new Set([...timeNames, ...dsNames]);

    const v = redeclare(shader.vertexShader, all);
    const states: string[] = [];
    const vSrc = v.src.replace(STATE_DECL, (_m, n: string) => {
      states.push(`${n} = iCp.${STATE[n]};`);
      return `float ${n};`;
    });
    const vSet = v.found.map((n) => (timeNames.has(n) ? `${n} = ${n}_k * bkT;` : `${n} = bkPc.z;`)).join("\n  ");
    // the plant's own wind (animation.ts reads uWdAmt and the world direction uWdDir through anWd())
    let vW = vSrc, windSet = "";
    // (uWdTime on that line is already renamed as a clock above)
    if (vW.includes("uniform float uWdAmt,") && vW.includes("transpose(mat3(modelMatrix)) * uWdDir")) {
      vW = vW.replace("uniform float uWdAmt,", "float uWdAmt;\nvec3 bkWdDir;\nuniform float uWdAmt_k,")
        .replace("transpose(mat3(modelMatrix)) * uWdDir", "transpose(mat3(modelMatrix)) * bkWdDir")
        .replace("uniform vec3 uWdDir;", "uniform vec3 uWdDir;\nvec3 bkWdU() { return uWdDir; }"); // before its #define
      shader.uniforms.uWdAmt_k = shader.uniforms.uWdAmt;
      windSet = `vec4 bkWd = texelFetch(uBkPlants, ivec2(5, bkRow), 0);
  uWdAmt = bkWd.x < 0.0 ? uWdAmt_k : bkWd.x;
  bkWdDir = bkWd.x < 0.0 ? bkWdU() : vec3(bkWd.y, 0.0, bkWd.z);`;
    }
    shader.vertexShader = VERT_HEAD + vW.replace(MAIN, (m) => `${m}
  int bkRow = int(iSl + 0.5);
  vec4 bkPc = texelFetch(uBkPlants, ivec2(4, bkRow), 0);
  bkT = uBT * bkPc.x + bkPc.y;
  vbT = bkT;
  vbDs = bkPc.z;
  vbFd = bkPc.w; // the plant's look cross-fade (fade.ts)
  ${states.join("\n  ")}
  bkModel = bkRealModel() * mat4(texelFetch(uBkPlants, ivec2(0, bkRow), 0), texelFetch(uBkPlants, ivec2(1, bkRow), 0), texelFetch(uBkPlants, ivec2(2, bkRow), 0), texelFetch(uBkPlants, ivec2(3, bkRow), 0));
  bkModelView = viewMatrix * bkModel;
  bkNormal = inverse(transpose(mat3(bkModelView)));
  ${windSet}
  ${vSet}`);

    const f = redeclare(shader.fragmentShader, all);
    const fSet = f.found.map((n) => (timeNames.has(n) ? `${n} = ${n}_k * vbT;` : `${n} = vbDs;`)).join("\n  ");
    shader.fragmentShader = FRAG_HEAD + f.src.replace(MAIN, (m) => `${m}\n  ${fSet}`);
    patchFadeShader(shader, "vbFd"); // the plant's look change, a front from the flower down (fade.ts)
  });
}

/**
 * Makes a part material (and its shadow material) draw garden batches. Call once, before it is first drawn.
 * `globalTime` = the garden's shared clock in seconds (each plant's time = it × rate + offset).
 */
export function applyGardenBatch(material: THREE.Material, globalTime: { value: number }) {
  const ud = material.userData;
  const times = new Set<object>();
  const anim = ud.anim as Record<string, object> | undefined;
  if (anim) for (const k of ["uAnTime", "uAnPlantTime", "uAnWTime", "uWdTime"]) if (anim[k]) times.add(anim[k]);
  for (const k of ["surfaceTime", "mixTime", "texInTime", "colorTexTime", "patternTime"]) if (ud[k]) times.add(ud[k]);
  const u = (material as THREE.ShaderMaterial).uniforms;
  if ((material as THREE.ShaderMaterial).isShaderMaterial && u?.uTime) times.add(u.uTime);
  const dissolve = (ud.dissolve as { uDsAll?: object } | undefined)?.uDsAll;
  const plants = (ud.bkPlants ??= { value: null }) as { value: unknown };
  patchOne(material, times, dissolve, globalTime, plants);
  if (ud.dsDepth) patchOne(ud.dsDepth as THREE.Material, times, dissolve, globalTime, plants);
}

/** Garden plant colour saturation (the garden's Sun, plant/environment.ts saturationOf): 1 = as designed. */
export const GARDEN_SAT = { value: 1 };

/**
 * Makes a garden plant material follow GARDEN_SAT: the surface colour (after its map and vertex colours) is pushed
 * toward or away from its grey. Patched once per material.
 */
export function applyGardenSat(material: THREE.Material) {
  if (material.userData.gardenSat) return;
  material.userData.gardenSat = true;
  patchShader(material, "garden-sat", (shader) => {
    if (!shader.fragmentShader.includes("#include <color_fragment>")) return;
    shader.uniforms.uGdSat = GARDEN_SAT;
    shader.fragmentShader = "uniform float uGdSat;\n" + shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n  diffuseColor.rgb = max(mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, uGdSat), 0.0);",
    );
  });
}
