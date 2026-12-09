// Pieces as instances (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md A). A part built as Pieces with
// `instanced` (plant/build.ts writePiecesInstanced) is one shared primitive plus one record per piece. This patch
// runs last on the part's materials and rebuilds, at the start of the vertex shader, what writePieces used to bake
// per corner:
//   position / normal  the primitive's corner placed by the piece's matrix (part space, as before)
//   aAlong             where it is along the part, 0 base → 1 tip
//   aPiece             x = the piece's ramp start, y = position across the piece
//   aAcross            across the part (angle around the axis, or across the width for blades)
// Every other layer (color, looks, animation, wither, dissolve) declares and reads those names as before; here
// their attribute declarations become plain variables and `position` / `normal` point at the placed corner.
import type * as THREE from "three";
import { patchShader } from "./shaderPatch";

const HEAD = /* glsl */ `
attribute vec4 iM0;
attribute vec4 iM1;
attribute vec4 iM2;
attribute vec4 iPiece;
attribute vec4 iRange;
attribute float iAxis;
float aAlong;
vec2 aPiece;
float aAcross;
vec3 piPosition;
vec3 piNormal;
void piSetup() {
  vec4 l = vec4(position, 1.0);
  piPosition = vec3(dot(iM0, l), dot(iM1, l), dot(iM2, l));
  mat3 t = mat3(iM0.xyz, iM1.xyz, iM2.xyz); // = transpose of the piece's 3x3
  piNormal = normalize(inverse(t) * normal);
  aPiece = vec2(iPiece.x, dot(position, iPiece.yzw) * 1.6);
  float al = iAxis < 0.5 ? piPosition.x : iAxis < 1.5 ? piPosition.y : length(piPosition.xz);
  aAlong = clamp((al - iRange.x) / iRange.y, 0.0, 1.0);
  aAcross = iAxis < 0.5 ? (piPosition.z - iRange.z) / iRange.w : atan(piPosition.z, piPosition.x) / 6.2831853 + 0.5;
}
#define position piPosition
#define normal piNormal
`;

const DECL = /attribute\s+(?:float|vec2|vec3|vec4)\s+(?:aAlong|aPiece|aAcross)\s*;/g;

function patchOne(material: THREE.Material) {
  if (material.userData.piecesInstanced) return;
  material.userData.piecesInstanced = true;
  patchShader(material, "pieces-instanced", (shader) => {
    shader.vertexShader = HEAD + shader.vertexShader.replace(DECL, "").replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m}\n  piSetup();`);
  });
}

/** Adds the patch to a part's materials (and their shadow materials). Call after every other patch. */
export function applyPieceInstancing(materials: (THREE.Material | null | undefined)[]) {
  for (const m of materials) {
    if (!m) continue;
    patchOne(m);
    if (m.userData.dsDepth) patchOne(m.userData.dsDepth);
  }
}
