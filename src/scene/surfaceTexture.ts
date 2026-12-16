// Texture 质感 (owner, 2026-12-15: "every plant surface is smooth; what else is there?"): a surface relief laid on a
// Natural part on top of its colors and pattern, picked in one click in Construct → Styling. Only the light changes
// (the normal, plus a little roughness in the grooves): colors and the player's Pattern stay as they are.
// Drawn in the part's rest position (`position` / part size), so it follows every bend and each copy gets its own
// stretch. Type, amount and scale are uniforms: switching a texture never compiles a new program (PERFORMANCE_RULES 13).
// Missing on a part = the part's light default (textureOf), so new flowers and the presets are not glass-smooth.
import * as THREE from "three";
import { HASH, NOISE, RELIEF } from "./glsl";
import { patchShader } from "./shaderPatch";
import type { PartName, TextureSpec, TextureType } from "../plant/spec";

export const TEXTURE_TYPES: TextureType[] = ["none", "fine", "wrinkled", "dimpled", "pebbled", "scaly", "cracked"];

/** The light texture a part has when the player never picked one. */
const PART_DEFAULT: Partial<Record<PartName, TextureSpec>> = {
  petals: { type: "fine", amount: 0.3, scale: 9 },
  leaves: { type: "wrinkled", amount: 0.3, scale: 6 },
  stem: { type: "fine", amount: 0.25, scale: 7 },
  center: { type: "pebbled", amount: 0.45, scale: 9 },
  sepals: { type: "fine", amount: 0.3, scale: 8 },
  fruit: { type: "dimpled", amount: 0.3, scale: 6 },
};
export const textureOf = (m: { texture?: TextureSpec }, part: PartName): TextureSpec | undefined => m.texture ?? PART_DEFAULT[part];
/** Where a texture picked by the player starts: its amount and scale. */
export const TEXTURE_START: Record<Exclude<TextureType, "none">, { amount: number; scale: number }> = {
  fine: { amount: 0.5, scale: 9 }, wrinkled: { amount: 0.55, scale: 5 }, dimpled: { amount: 0.55, scale: 5 },
  pebbled: { amount: 0.6, scale: 7 }, scaly: { amount: 0.55, scale: 6 }, cracked: { amount: 0.6, scale: 4 },
};

const FRAG_HEAD = /* glsl */ `
${HASH}
${NOISE}
${RELIEF}
uniform int uTxType;
uniform float uTxAmount, uTxScale, uTxSize;
varying vec3 vTxP;
vec2 txCells(vec3 p) { // nearest and second nearest point
  vec3 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 h = vec3(hash31(i + g), hash31(i + g + 19.7), hash31(i + g + 41.3));
    vec3 r = g + h - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(sqrt(d1), sqrt(d2));
}
// The height of the surface, 0 – 1
float txAt(vec3 p) {
  if (uTxType == 1) return 0.65 * noise3(p * 2.0) + 0.35 * noise3(p * 4.7 + 3.1);           // fine: soft grain
  if (uTxType == 2) {                                                                       // wrinkled: folded crests
    vec3 q = p + vec3(noise3(p * 0.7), noise3(p * 0.7 + 5.2), noise3(p * 0.7 + 9.7)) * 1.4;
    float n = noise3(q), m = noise3(q * 2.1 + 7.0);
    return 0.7 * (1.0 - abs(2.0 * n - 1.0)) + 0.3 * (1.0 - abs(2.0 * m - 1.0));
  }
  vec2 c = txCells(p);
  if (uTxType == 3) return smoothstep(0.0, 0.9, c.x);                                       // dimpled: hammered hollows
  if (uTxType == 4) return 1.0 - smoothstep(0.0, 0.75, c.x);                                // pebbled: raised beads
  if (uTxType == 5) return smoothstep(0.0, 0.5, c.y - c.x) * (1.0 - 0.5 * c.x);             // scaly: each cell a scale
  return smoothstep(0.0, 0.16, c.y - c.x);                                                  // cracked: thin grooves
}
`;

/** Lays the texture on a Natural (Standard / Physical) material. `lite` = the garden: slope from neighbouring pixels. */
export function applyTexture(material: THREE.Material, t: TextureSpec | undefined, o: { size: number; lite?: boolean }) {
  const u = {
    uTxType: { value: Math.max(0, TEXTURE_TYPES.indexOf(t?.type ?? "none")) },
    uTxAmount: { value: t && t.type !== "none" ? t.amount : 0 },
    uTxScale: { value: t?.scale ?? 6 },
    uTxSize: { value: Math.max(o.size, 0.01) },
  };
  patchShader(material, `texture-${o.lite ? "l" : "f"}`, (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTxSize;\nvarying vec3 vTxP;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vTxP = position / uTxSize;
#ifdef USE_INSTANCING
  vTxP += instanceMatrix[3].xyz * 5.17; // each copy its own stretch
#endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAG_HEAD}`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
if (uTxAmount > 0.0 && uTxType > 0) {
  vec3 txP = vTxP * uTxScale, txPx = dFdx(txP), txPy = dFdy(txP);
  float txH = txAt(txP);
  ${o.lite
    ? "vec2 txD = vec2(dFdx(txH), dFdy(txH));"
    : "vec2 txD = vec2(txAt(txP + txPx), txAt(txP + txPy)) - txH;"}
  // as high as the bumps are wide; gone where they get finer than the pixels
  // its finest detail per type (fine grain and thin cracks are much finer than one cell): far away it fades out rather
  // than sparkling, which turned a part pale
  float txFine = uTxType == 1 ? 4.7 : uTxType == 2 ? 3.0 : uTxType == 6 ? 7.0 : uTxType == 5 ? 3.0 : 1.6;
  float txTall = uTxAmount * uTxSize * 0.45 / max(uTxScale, 1.0) * aaKeep(length(vec2(length(txPx), length(txPy))) * txFine);
  normal = reliefNormal(normal, vViewPosition, clamp(txD, -0.6, 0.6) * txTall, faceDirection);
  #ifdef STANDARD
  roughnessFactor = min(1.0, roughnessFactor + (1.0 - txH) * uTxAmount * 0.15); // not in Pearl (matcap)
  #endif
}`);
  });
}
