// Lays the paint simulation (paintSim.ts) over a plant part's own material: colour, gloss while wet, and relief from
// the film's thickness. Added as one more shader patch (scene/shaderPatch.ts) on Natural materials
// (MeshStandard / MeshPhysical), after all the others, so it follows every bend of the part (leaf pose, bloom, wind).
// Each copy of a part picks one square of the paint atlas from its instance number, so copies are painted apart.
import * as THREE from "three";
import { patchShader } from "../scene/shaderPatch";
import type { PaintLookUniforms } from "./paintSim";

const FRAG_HEAD = /* glsl */ `
uniform sampler2D uPaintWet;
uniform sampler2D uPaintDry;
uniform float uPaintTiles;
uniform float uPaintTileTexels;
uniform float uPaintAmount;
uniform float uPaintRelief;
uniform float uPaintWetRough;
uniform float uPaintDryRough;
uniform float uPaintPalette;
uniform float uPaintColor; // 0 = strokes only: relief and gloss, the part keeps its color
uniform float uPaintSalt;
varying vec2 vPaintUv;
varying float vPaintCopy;
// The copy's square of the atlas, and this fragment's place in it (inset half a texel: no bleeding from a neighbour)
vec2 paintAtlasUv(vec2 uv) {
  float n = uPaintTiles * uPaintTiles;
  float idx = floor(fract(sin(floor(vPaintCopy + 0.5) * 12.9898 + uPaintSalt) * 43758.5453) * n);
  vec2 tile = vec2(mod(idx, uPaintTiles), floor(idx / uPaintTiles));
  float inset = 1.5 / uPaintTileTexels;
  return (tile + clamp(uv, inset, 1.0 - inset)) / uPaintTiles;
}
float paintFilm(vec2 a) { return texture(uPaintWet, a).a + texture(uPaintDry, a).a; }
`;

// Runs just before the lights read the surface (lights_physical_fragment): diffuseColor, roughnessFactor and normal
// are final there in every Natural material.
const FRAG_BODY = /* glsl */ `
{
  vec2 pa = paintAtlasUv(vPaintUv);
  vec4 pw = texture(uPaintWet, pa);
  vec4 pd = texture(uPaintDry, pa);
  float film = pw.a + pd.a;
  float cover = (1.0 - exp(-film / 18.0)) * uPaintAmount;
  if (cover > 0.002) {
    // what is seen: the wet film over the dry stack, both composited over a neutral 0.5 ground
    vec3 wetC = pw.a > 1e-4 ? pw.rgb / pw.a : vec3(0.5);
    vec3 seen = mix(pd.rgb, wetC, 1.0 - exp(-pw.a / 18.0));
    float own = max(1.0 - exp(-film / 18.0), 1e-3);
    // tone: 0.5 grey leaves the surface as it is, lighter / darker / tinted strokes shade it;
    // palette: the paint's own colour, recovered from over the grey ground
    vec3 toned = diffuseColor.rgb * 2.0 * seen;
    vec3 pigment = clamp(vec3(0.5) + (seen - vec3(0.5)) / own, 0.0, 1.0);
    vec3 painted = mix(toned, pigment, uPaintPalette);
    float wet = clamp(pw.a / 30.0, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, painted * (1.0 - 0.12 * wet), cover * uPaintColor);
    roughnessFactor = mix(roughnessFactor, mix(uPaintDryRough, uPaintWetRough, wet), cover);
    // relief: the film's slope across the atlas, turned into the surface's frame from screen derivatives
    float px = 1.0 / (uPaintTileTexels * uPaintTiles);
    vec2 slope = vec2(paintFilm(pa + vec2(px, 0.0)) - paintFilm(pa - vec2(px, 0.0)),
                      paintFilm(pa + vec2(0.0, px)) - paintFilm(pa - vec2(0.0, px))) * 0.004 * uPaintRelief * uPaintAmount;
    vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
    vec2 st0 = dFdx(vPaintUv), st1 = dFdy(vPaintUv);
    vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
    vec3 T = q1p * st0.x + q0p * st1.x;
    vec3 B = q1p * st0.y + q0p * st1.y;
    float det = max(dot(T, T), dot(B, B));
    if (det > 0.0) {
      float sc = inversesqrt(det);
      normal = normalize(normal - (T * sc) * slope.x - (B * sc) * slope.y);
    }
  }
}
`;

/**
 * Most plant parts have no UVs (blades carry aAlong / aAcross instead), so the paint gets its own: across x along for
 * blades, else a flat projection on the part's two widest sides. Added once as the "uv" attribute, which the plant's
 * own materials don't read.
 */
export function ensurePaintUv(g: THREE.BufferGeometry) {
  if (g.attributes.uv || g.userData.paintUv) return;
  g.userData.paintUv = true;
  const along = g.attributes.aAlong, across = g.attributes.aAcross, pos = g.attributes.position;
  const n = pos.count, uv = new Float32Array(n * 2);
  let spread = 0;
  if (along && across) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const v = along.getX(i); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    spread = hi - lo;
  }
  if (spread > 0.5) {
    for (let i = 0; i < n; i++) { uv[i * 2] = across!.getX(i); uv[i * 2 + 1] = along!.getX(i); }
  } else {
    if (!g.boundingBox) g.computeBoundingBox();
    const lo = g.boundingBox!.min, size = g.boundingBox!.getSize(new THREE.Vector3());
    const axes = [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a)); // two widest sides
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 2; k++) {
        const ax = axes[k];
        uv[i * 2 + k] = (pos.getComponent(i, ax) - lo.getComponent(ax)) / Math.max(size.getComponent(ax), 1e-6);
      }
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
}

const salt = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (h % 1000) / 7.3;
};

/** Adds the paint layer to a Natural material once. Other materials (Pearl, Dream, looks…) are left as they are. */
export function applyPaint(material: THREE.Material, look: PaintLookUniforms) {
  if (material.userData.paintOn || !(material instanceof THREE.MeshStandardMaterial)) return;
  material.userData.paintOn = true;
  const own = { uPaintSalt: { value: salt(material.uuid) } };
  patchShader(material, "paint", (s) => {
    if (!s.fragmentShader.includes("#include <lights_physical_fragment>") || !s.vertexShader.includes("void main() {")) return;
    Object.assign(s.uniforms, look, own);
    s.vertexShader = "varying vec2 vPaintUv;\nvarying float vPaintCopy;\n" +
      s.vertexShader.replace("void main() {", "void main() {\n  vPaintUv = uv;\n  vPaintCopy = float(gl_InstanceID);");
    s.fragmentShader = FRAG_HEAD + s.fragmentShader.replace("#include <lights_physical_fragment>", FRAG_BODY + "\n#include <lights_physical_fragment>");
  }, true);
}
