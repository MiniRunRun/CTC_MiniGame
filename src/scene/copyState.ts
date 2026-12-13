// Per-copy data of a part drawn as copies (Plant.tsx <Instances>, garden batches), packed into two vertex
// attributes (P0 fix, 2026-12-12: "Too many attributes (aPiece)"). WebGL gives a shader 16 vertex slots: the copy
// matrix takes 4, and a busy part (a flower center with roots and tips, Pieces with along / piece / across) already
// declares 10 or more of its own. Every name a shader declares takes a slot even when the geometry lacks it, so the
// old per-copy floats (anchor, aWither, aUnfold, aBloom, aGone) plus three's instanceColor for the care tint could
// push a part past 16 and its program failed to link (the part vanished). Now every copy carries:
//   cpAnchor  xyz = where it is attached to the stem (the old `anchor`), w = its tint (tint.ts, was instanceColor)
//   iCp       x = wither, y = unfold, z = bloom, w = gone (the garden batch's format, batchPatch.ts)
// The layers keep reading the old names: their attribute declarations become plain variables set at the start of
// main(), and the tint is applied to the surface color after <color_fragment>, as instanceColor was.
import type * as THREE from "three";
import { patchShader } from "./shaderPatch";

const VERT_HEAD = /* glsl */ `
#ifdef USE_INSTANCING
attribute vec4 cpAnchor;
attribute vec4 iCp;
varying vec3 vCpTint;
// tint.ts tintRGB: integer part = warmth (tenths), fraction = brightness shift
vec3 cpTintRGB(float v) {
  float k = floor(v + 0.5), b = v - k, h = k / 10.0;
  return vec3(1.0 + b + 0.1 * h, 1.0 + b * 0.9 + 0.015 * h, 1.0 + b * 0.6 - 0.13 * h);
}
#endif
`;

const STATE = { aWither: ["x", "ATTR_WITHER"], aUnfold: ["y", "ATTR_UNFOLD"], aBloom: ["z", "ATTR_BLOOM"], aGone: ["w", "ATTR_GONE"] } as Record<string, [string, string]>;
const STATE_DECL = /attribute\s+float\s+(aWither|aUnfold|aBloom|aGone)\s*;/g;
const ANCHOR_DECL = /attribute\s+vec3\s+anchor\s*;/;
const MAIN = /void\s+main\s*\(\s*\)\s*\{/;

function patchOne(material: THREE.Material, tint: boolean) {
  if (material.userData.copyState) return;
  material.userData.copyState = true;
  patchShader(material, "copy-state", (shader) => {
    const found = new Set<string>();
    let v = shader.vertexShader.replace(STATE_DECL, (_m, n: string) => {
      found.add(n);
      return `float ${n};`;
    });
    const anchor = ANCHOR_DECL.test(v);
    if (anchor) v = v.replace(ANCHOR_DECL, "vec3 anchor;");
    const set = [...found].map((n) => `#ifdef ${STATE[n][1]}\n  ${n} = iCp.${STATE[n][0]};\n#endif`);
    // `anchor` is declared only when the part follows the stem (animation.ts ANIM_FOLLOW)
    if (anchor) set.push("#ifdef ANIM_FOLLOW\n  anchor = cpAnchor.xyz;\n#endif");
    if (tint) set.push("vCpTint = cpTintRGB(cpAnchor.w);");
    shader.vertexShader = VERT_HEAD + v.replace(MAIN, (m) => `${m}\n#ifdef USE_INSTANCING\n  ${set.join("\n  ")}\n#endif`);
    if (tint && shader.fragmentShader.includes("#include <color_fragment>"))
      shader.fragmentShader = "#ifdef USE_INSTANCING\nvarying vec3 vCpTint;\n#endif\n" + shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\n#ifdef USE_INSTANCING\n  diffuseColor.rgb *= vCpTint;\n#endif",
      );
  }, true);
}

/** Adds the packed per-copy data to a copied part's materials (and their shadow material, without the tint). */
export function applyCopyState(materials: (THREE.Material | null | undefined)[]) {
  for (const m of materials) {
    if (!m) continue;
    patchOne(m, true);
    if (m.userData.dsDepth) patchOne(m.userData.dsDepth as THREE.Material, false);
  }
}

/** Fills the two per-copy buffers (cpAnchor: itemSize 4, iCp: itemSize 4) from copy `i`'s data at slot `at`. */
export function writeCopyState(anchor: Float32Array, state: Float32Array, at: number, p: THREE.Vector3, tint: number, wither: number, unfold: number, bloom: number, gone: number) {
  const o = at * 4;
  anchor[o] = p.x;
  anchor[o + 1] = p.y;
  anchor[o + 2] = p.z;
  anchor[o + 3] = tint;
  state[o] = wither;
  state[o + 1] = unfold;
  state[o + 2] = bloom;
  state[o + 3] = gone;
}
