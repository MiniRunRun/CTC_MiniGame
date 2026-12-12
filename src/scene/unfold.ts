// Growing State: young leaves come out folded and curled, then open (幼叶对折、卷着长出来再展开).
// Real young leaves are not small copies of the adult leaf: the two halves are folded up along the midrib, the
// blade is curled upward and it is paler (yellow-green). `aUnfold` (per copy, 0 folded → 1 open, set by
// Plant.tsx <Instances>) drives it in the vertex shader, so it costs nothing when every leaf is open.
// Leaf / blade space (plant/blade.ts): length along +X, width along Z, front face +Y.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import { canWither } from "./wither";

const VERT_HEAD = /* glsl */ `
varying float vUnfold;
uniform float uUfLen;
#if defined(USE_INSTANCING) && !defined(ATTR_UNFOLD)
#define ATTR_UNFOLD
attribute float aUnfold;
#endif
float ufAmount() {
#ifdef USE_INSTANCING
  return 1.0 - clamp(aUnfold, 0.0, 1.0);
#else
  return 0.0;
#endif
}
// Fold each half up around the midrib (X axis): both halves rise toward +Y, faces turning toward each other.
// side = which half (sign of the vertex's z), so normals turn with their own vertex.
vec3 ufFold(vec3 v, float side, float f) {
  float a = f * 1.0 * side; // ~57° when fully folded: a closed "V", still reading as a leaf
  float c = cos(a), s = sin(a);
  return vec3(v.x, v.y * c + v.z * s, -v.y * s + v.z * c);
}
`;
const NORMAL_MAIN = /* glsl */ `
{
  float ufF = ufAmount();
  if (ufF > 0.001) objectNormal = ufFold(objectNormal, sign(position.z), ufF);
}
`;
const VERT_MAIN = /* glsl */ `
{
  float ufF = ufAmount();
  vUnfold = 1.0 - ufF;
  if (ufF > 0.001) {
    float along = clamp(transformed.x / max(uUfLen, 1e-4), 0.0, 1.5);
    transformed = ufFold(transformed, sign(transformed.z), ufF);
    // Curl the blade up and in toward the tip (a young leaf is rolled, the tip is last to open), and narrow it.
    transformed.y += ufF * 0.3 * uUfLen * along * along;
    transformed.x *= 1.0 - 0.1 * ufF * along;
    transformed.z *= 1.0 - 0.15 * ufF;
  }
}
`;
const FRAG_HEAD = /* glsl */ `
varying float vUnfold;
`;
// Young leaves are paler and more yellow-green; they darken as they open and harden.
const FRAG_MAIN = /* glsl */ `
{
  float young = 1.0 - vUnfold;
  if (young > 0.001) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.25, 0.7) + vec3(0.06, 0.08, 0.0), young * 0.6);
}
`;

/** Adds the folding to a leaf material. `length` = leaf length (for the curl toward the tip). */
export function applyUnfold(material: THREE.Material, length: number) {
  if (!canWither(material)) return; // same material kinds as wither.ts
  const uLen = { value: length };
  patchShader(material, "unfold", (shader) => {
    shader.uniforms.uUfLen = uLen;
    shader.vertexShader = (VERT_HEAD + shader.vertexShader)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${NORMAL_MAIN}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
    shader.fragmentShader = (FRAG_HEAD + shader.fragmentShader).replace(
      "#include <normal_fragment_begin>",
      `${FRAG_MAIN}\n#include <normal_fragment_begin>`,
    );
  });
}
