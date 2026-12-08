// Growing State for the fused whole flower (Build → Fused + whole flower 整朵融合花).
// That flower is one melted shape per flower head (plant/fused.ts), not separate petals, so the per-petal growth
// (opening from the bud, each petal on its own timing, drooping and shrinking as it wilts, dissolving away in
// scatter death) can't move instances. Instead the shape is skinned to its petals like bones: every vertex knows its
// two nearest petals and how much it follows each (aOrgan / aOrgW, written by fused.ts; the rest of the weight is the
// center, which stays put). Per flower head and petal, assemble.ts works out how that petal has moved from where the
// shape was melted (a 3×4 matrix) plus how far it has dissolved; Plant.tsx packs that into a float texture — one row
// per head (gl_InstanceID), four texels per petal — and the vertex shader blends the petals' moves (linear blend
// skinning), so melted joins stretch smoothly. The dissolve amount goes to dissolve.ts through `fzGone`.
import * as THREE from "three";
import { patchShader } from "./shaderPatch";
import type { Assembly } from "../plant/assemble";

export interface FusedRig {
  uFzTex: { value: THREE.DataTexture };
  uFzOn: { value: number };
}

const VERT_HEAD = /* glsl */ `
#ifdef USE_INSTANCING
#define FZ_RIG
attribute vec2 aOrgan;
attribute vec2 aOrgW;
uniform sampler2D uFzTex;
uniform float uFzOn;
float fzGone = 0.0;
mat4 fzPetal(float organ) {
  int c = int(organ + 0.5) * 4;
  int r = gl_InstanceID;
  vec4 a = texelFetch(uFzTex, ivec2(c, r), 0);
  vec4 b = texelFetch(uFzTex, ivec2(c + 1, r), 0);
  vec4 d = texelFetch(uFzTex, ivec2(c + 2, r), 0);
  return mat4(a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0);
}
mat4 fzBlend() {
  float wc = max(0.0, 1.0 - aOrgW.x - aOrgW.y);
  return fzPetal(aOrgan.x) * aOrgW.x + fzPetal(aOrgan.y) * aOrgW.y + mat4(1.0) * wc;
}
#endif
`;
const NORMAL_MAIN = /* glsl */ `
#ifdef USE_INSTANCING
  if (uFzOn > 0.5) objectNormal = normalize(mat3(fzBlend()) * objectNormal);
#endif
`;
const VERT_MAIN = /* glsl */ `
#ifdef USE_INSTANCING
  if (uFzOn > 0.5) {
    transformed = (fzBlend() * vec4(transformed, 1.0)).xyz;
    int r = gl_InstanceID;
    fzGone = texelFetch(uFzTex, ivec2(int(aOrgan.x + 0.5) * 4 + 3, r), 0).x * aOrgW.x
           + texelFetch(uFzTex, ivec2(int(aOrgan.y + 0.5) * 4 + 3, r), 0).x * aOrgW.y;
    fzGone /= max(aOrgW.x + aOrgW.y, 1e-3); // the center part of a vertex goes with its petals
  }
#endif
`;

function emptyTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

export function makeFusedRig(): FusedRig {
  return { uFzTex: { value: emptyTexture() }, uFzOn: { value: 0 } };
}

/** Adds the rig to a material (and, through the same uniforms, to its shadow material). */
export function applyFusedRig(material: THREE.Material, rig: FusedRig) {
  patchShader(material, "fzrig", (shader) => {
    shader.uniforms.uFzTex = rig.uFzTex;
    shader.uniforms.uFzOn = rig.uFzOn;
    shader.vertexShader = (VERT_HEAD + shader.vertexShader)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${NORMAL_MAIN}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_MAIN}`);
  });
}

/** Loads this frame's petal moves (assembly.fused) into the rig; off (shape as melted) when there are none. */
export function updateFusedRig(rig: FusedRig, fused: Assembly["fused"], heads: number) {
  if (!fused || fused.petals === 0 || heads === 0) {
    rig.uFzOn.value = 0;
    return;
  }
  const w = fused.petals * 4, h = heads;
  let tex = rig.uFzTex.value;
  if (tex.image.width !== w || tex.image.height !== h) {
    tex.dispose();
    tex = new THREE.DataTexture(new Float32Array(w * h * 4), w, h, THREE.RGBAFormat, THREE.FloatType);
    rig.uFzTex.value = tex;
  }
  (tex.image.data as Float32Array).set(fused.data.subarray(0, w * h * 4));
  tex.needsUpdate = true;
  rig.uFzOn.value = 1;
}

export function disposeFusedRig(rig: FusedRig) {
  rig.uFzTex.value.dispose();
}
