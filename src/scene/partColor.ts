// Part color (Material → Color 颜色): ONE ramp per part + what picks the spot on it (spec ColorSpec).
// Geometry only stores where each point is — `aAlong` (base → tip, 0–1) and `aPiece` (piece start, spot across the
// piece), written by blade.ts / build.ts / fused.ts or filled in by ensureAlong() — and this file turns that into a
// color for every material:
//   natural / pearl (tint): injected into three's own shader (onBeforeCompile), sets the vertex color per corner
//   dream: reads the same uniforms in its own shader (dreamMaterial.ts), per pixel
//   glitch: keeps its own grey levels (that's its look)
// by = "part" means "no ramp, the part's own Form colors as built" → nothing is injected.
import * as THREE from "three";
import type { ColorSpec } from "../plant/spec";
import { ALONG, PART_COLOR } from "./glsl";
import { patchShader } from "./shaderPatch";
import { applyTexInput } from "./texInput";
import { TEX_INPUT_DEFAULT } from "../plant/spec";

// image (6) is drawn by surface.ts; Dream treats it like facing.
// texture (8) is drawn per pixel by texInput.ts (prefix "Pt"); Dream and Frost treat it like facing.
const BY = { part: 0, along: 1, up: 2, facing: 3, noise: 4, piece: 5, image: 6, direction: 7, texture: 8 } as const;

export interface PartColorUniforms {
  uPcRamp: { value: THREE.Color[] };
  uPcN: { value: number };
  uPcRepeat: { value: number };
  uPcShift: { value: number };
  uPcLevels: { value: number };
  uPcSpread: { value: number };
  uPcScale: { value: number };
  uPcBy: { value: number };
  uPcDir: { value: THREE.Vector3 };
  uPcDirBy: { value: number };
  uPcCenter: { value: THREE.Vector3 };
  uPcRadius: { value: number };
}

/**
 * Uniforms for a part's color. `size` = the part's length, so noise has a few blobs per part. `bounds` = the
 * geometry's bounding sphere, so a Direction gradient runs exactly from one side of the shape to the other.
 */
export function partColorUniforms(c: ColorSpec, size: number, bounds?: THREE.Sphere): PartColorUniforms {
  const dir = new THREE.Vector3(...(c.dir ?? [0, 1, 0]));
  if (dir.lengthSq() < 1e-6) dir.set(0, 1, 0);
  const ramp = c.ramp.slice(0, 5).map((h) => new THREE.Color(h)); // THREE.Color is linear; shaders convert back
  while (ramp.length < 5) ramp.push(ramp[ramp.length - 1].clone());
  return {
    uPcRamp: { value: ramp },
    uPcN: { value: Math.max(2, Math.min(5, c.ramp.length)) },
    uPcRepeat: { value: c.repeat },
    uPcShift: { value: c.shift ?? 0 },
    uPcLevels: { value: c.levels ?? 0 },
    uPcSpread: { value: c.spread },
    uPcScale: { value: 2.5 / Math.max(size, 0.02) },
    uPcBy: { value: BY[c.by] },
    uPcDir: { value: dir.normalize() },
    uPcDirBy: { value: c.dirBy === "facing" ? 1 : 0 },
    uPcCenter: { value: bounds ? bounds.center.clone() : new THREE.Vector3() },
    uPcRadius: { value: Math.max(bounds ? bounds.radius : size * 0.5, 1e-3) },
  };
}

/** Vertex attributes and the ramp code, pasted after `#include <common>` in the vertex shader. */
const HEADER = /* glsl */ `
${ALONG}
attribute vec2 aPiece;
${PART_COLOR}
`;

// After <project_vertex>: objectNormal / transformedNormal / mvPosition are ready (instancing included).
const SET_COLOR = /* glsl */ `
#ifdef USE_COLOR
#ifdef PC_PIECE_PIXEL
  vColor.rgb = vec3(1.0);
  vPcPiece = aPiece;
#else
{
  float pcFacing = abs(dot(normalize(transformedNormal), normalize(-mvPosition.xyz)));
  vColor.rgb = partColor(partRaw(aAlong, aPiece, normalize(objectNormal), position, pcFacing));
}
#endif
#endif
`;

// Color by Piece per pixel (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md E). The spot on the ramp inside a piece
// is a straight line across it (aPiece: start + position across), which a plain 12-triangle cube carries exactly
// from corner to corner, while the ramp itself bends. Worked out per corner, a piece needed 8×8×8-subdivided cubes
// (~770 triangles) to show its gradient: one flower of the owner's was 708 000 triangles a plant and most of the
// garden's GPU time. Per pixel, plain cubes are enough and the gradient is exact. Natural Motion's color flow
// (naturalMotion.ts, NM_FLOW) is followed here too.
const PIECE_PIXEL_VERT = /* glsl */ `
#define PC_PIECE_PIXEL
varying vec2 vPcPiece;
`;
const PIECE_PIXEL_FRAG_HEAD = /* glsl */ `
${PART_COLOR}
varying vec2 vPcPiece;
`;
const PIECE_PIXEL_FRAG = /* glsl */ `
#ifdef USE_COLOR
{
  float pcRaw = wrap01(vPcPiece.x + uPcSpread * vPcPiece.y);
  vec3 pcCol = partColor(pcRaw);
#ifdef NM_FLOW
  if (uNmTime > 0.0) {
    float nmRaw = pcRaw - uNmTime * 0.12;
    pcCol = partColor(1.0 - abs(fract(nmRaw * 0.5) * 2.0 - 1.0));
  }
#endif
  diffuseColor.rgb *= pcCol;
}
#endif
`;

/**
 * Makes a three.js built-in material (MeshStandardMaterial, MeshMatcapMaterial) take its colors from the part's
 * ramp. Turns vertex colors on, since the ramp result travels in vColor. Does nothing for by = "part".
 */
export function applyPartColor(material: THREE.Material, c: ColorSpec, size: number, bounds?: THREE.Sphere, round = false) {
  if (c.by === "texture") {
    // Color by texture: the texture engine's value picks the spot on the ramp, per pixel — the same code as a style's
    // Input → Color (texInput.ts), with its own prefix so a part can have both.
    const t = c.texture ?? { tex: "noise" as const, scale: 6, flow: 0 };
    applyTexInput(material, { ...TEX_INPUT_DEFAULT, ...t, use: "color", amount: 1, invert: false }, c, size, bounds, round, "Pt");
    return;
  }
  if (c.by === "part" || c.by === "image") return;
  const u = partColorUniforms(c, size, bounds);
  (material as THREE.MeshStandardMaterial).vertexColors = true;
  // A ramp is the whole color: don't multiply by the part's single Form color.
  const m = material as THREE.MeshStandardMaterial;
  if (m.color) m.color.set("#ffffff");
  const piece = c.by === "piece";
  patchShader(material, piece ? "partcolor-piece" : "partcolor", (shader) => {
    Object.assign(shader.uniforms, u);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${piece ? PIECE_PIXEL_VERT : ""}${HEADER}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${SET_COLOR}`);
    // before <color_fragment>, so layers added after it (look, surface …) see the finished color as before
    if (piece)
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${PIECE_PIXEL_FRAG_HEAD}`)
        .replace("#include <color_fragment>", `${PIECE_PIXEL_FRAG}\n#include <color_fragment>`);
  });
}
