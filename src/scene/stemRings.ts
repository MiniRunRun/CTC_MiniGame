// Stems drawn in the shader (owner, 2026-12-09, docs/INSTANCING_RESEARCH.md D: "Yes, do D"). A growing stem used
// to be built as a new tube mesh (three's TubeGeometry, tapered) every time its plant grew a little: ~0.35 ms and
// ~40 KB of fresh vertex buffers per update, for every plant. Now, in the garden, a stem is drawn from:
//   a shared template   only the tube's topology: per vertex its ring (row) and its place around the ring; one per
//                       list of tube sizes (main stem 64×10, pedicels 8×6, …), shared by every plant with that list
//   a ring texture      per plant, ~3 KB: for each ring its center, radius and frame (normal, binormal), written on
//                       the CPU from the layout's tube recipes (plant/layout.ts StemTube)
// and the vertex shader puts each corner where TubeGeometry + taperedTube put it: center + radius × (−cos v · N +
// sin v · B), with that direction as the normal. aAlong / aAcross (Color, Mix, looks) are worked out from the
// placed corner the way plant/build.ts measures them on a built stem.
import * as THREE from "three";
import type { StemTube } from "../plant/layout";
import { patchShader } from "./shaderPatch";

/** Rings per texture row (3 texels each: center + radius, normal, binormal). */
const PER_ROW = 64;

// ---- template -------------------------------------------------------------------------------------------------

interface Template { key: string; geometry: THREE.BufferGeometry; refs: number }
const TEMPLATES = new Map<string, Template>();

/** The tube sizes of a stem, which is all the template depends on. */
export function tubesKey(tubes: StemTube[]): string {
  return tubes.map((t) => `${t.segments}x${t.radial}`).join(",");
}

function buildTemplate(tubes: StemTube[]): THREE.BufferGeometry {
  let verts = 0, tris = 0;
  for (const t of tubes) {
    verts += (t.segments + 1) * (t.radial + 1);
    tris += t.segments * t.radial * 2;
  }
  const pos = new Float32Array(verts * 3); // x = ring row, y = place around the ring (0 – 1), z unused
  const uv = new Float32Array(verts * 2);
  const index = new (verts > 65535 ? Uint32Array : Uint16Array)(tris * 3);
  let v = 0, k = 0, row = 0;
  for (const t of tubes) {
    const first = v;
    for (let i = 0; i <= t.segments; i++, row++)
      for (let j = 0; j <= t.radial; j++, v++) {
        pos[v * 3] = row;
        pos[v * 3 + 1] = j / t.radial;
        uv[v * 2] = i / t.segments;
        uv[v * 2 + 1] = j / t.radial;
      }
    // the same triangles as TubeGeometry
    const w = t.radial + 1;
    for (let j = 1; j <= t.segments; j++)
      for (let i = 1; i <= t.radial; i++) {
        const a = first + w * (j - 1) + (i - 1), b = first + w * j + (i - 1), c = first + w * j + i, d = first + w * (j - 1) + i;
        index[k++] = a; index[k++] = b; index[k++] = d;
        index[k++] = b; index[k++] = c; index[k++] = d;
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); // never culled by its (meaningless) positions
  g.userData.stemRings = true;
  return g;
}

/** Frees a template nobody holds any more, a moment later (a plant changing back, or the next plant, picks it up). */
function dropLater(t: Template) {
  setTimeout(() => {
    if (t.refs > 0 || TEMPLATES.get(t.key) !== t) return;
    TEMPLATES.delete(t.key);
    t.geometry.dispose();
  }, 2000);
}
/** The shared template for these tube sizes (made if needed). Hold it with retainTemplate while it is drawn. */
export function templateFor(tubes: StemTube[]): Template {
  const key = tubesKey(tubes);
  let t = TEMPLATES.get(key);
  if (!t) {
    t = { key, geometry: buildTemplate(tubes), refs: 0 };
    TEMPLATES.set(key, t);
    dropLater(t);
  }
  return t;
}
export function retainTemplate(t: Template) {
  t.refs++;
}
export function releaseTemplate(t: Template) {
  t.refs--;
  dropLater(t);
}

/** A sphere around the stem these tubes make (what a built stem's bounding sphere would be, near enough). */
export function tubeBounds(tubes: StemTube[]): THREE.Sphere {
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const t of tubes)
    for (let i = 0; i <= t.segments; i += Math.max(1, t.segments >> 3)) {
      t.curve.getPointAt(i / t.segments, p);
      const r = Math.max(t.r0, t.r1) * (t.radius ? 1.3 : 1); // nodes and the collar swell a little
      box.expandByPoint(p.clone().addScalar(r));
      box.expandByPoint(p.clone().addScalar(-r));
    }
  return box.getBoundingSphere(new THREE.Sphere());
}

// ---- ring texture ---------------------------------------------------------------------------------------------

/** A plant's rings, bound to its stem materials (applyStemRings). */
export interface StemRings {
  uStRings: { value: THREE.DataTexture | null };
  /** Height range of the stem: lowest point, span (for aAlong). */
  uStRange: { value: THREE.Vector2 };
}
export const makeStemRings = (): StemRings => ({ uStRings: { value: null }, uStRange: { value: new THREE.Vector2(0, 1) } });
export function disposeStemRings(r: StemRings) {
  r.uStRings.value?.dispose();
  r.uStRings.value = null;
}

const P = new THREE.Vector3();
/** Writes every ring of these tubes (center, radius, frame) into the plant's ring texture. */
export function writeStemRings(r: StemRings, tubes: StemTube[]) {
  let rows = 0;
  for (const t of tubes) rows += t.segments + 1;
  const height = Math.max(1, Math.ceil(rows / PER_ROW));
  let tex = r.uStRings.value;
  if (!tex || tex.image.height !== height) {
    tex?.dispose();
    tex = new THREE.DataTexture(new Float32Array(PER_ROW * 3 * height * 4), PER_ROW * 3, height, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    r.uStRings.value = tex;
  }
  const data = tex.image.data as Float32Array;
  let row = 0, lo = Infinity, hi = -Infinity;
  for (const t of tubes) {
    const frames = t.curve.computeFrenetFrames(t.segments, false);
    for (let i = 0; i <= t.segments; i++, row++) {
      const u = i / t.segments;
      t.curve.getPointAt(u, P);
      let rad = t.radius ? t.radius(u) : THREE.MathUtils.lerp(t.r0, t.r1, u);
      // pointed tip (plant/stem.ts taperedTube)
      if (t.pinch > 0) rad *= 1 - t.pinch * 0.85 * THREE.MathUtils.smoothstep(u, 0.88, 1);
      const N = frames.normals[i], B = frames.binormals[i];
      const o = ((row % PER_ROW) * 3 + Math.floor(row / PER_ROW) * PER_ROW * 3) * 4;
      data[o] = P.x; data[o + 1] = P.y; data[o + 2] = P.z; data[o + 3] = rad;
      data[o + 4] = N.x; data[o + 5] = N.y; data[o + 6] = N.z;
      data[o + 8] = B.x; data[o + 9] = B.y; data[o + 10] = B.z;
      // the corners' height range, as plant/build.ts measures it on a built stem
      for (let j = 0; j <= t.radial; j++) {
        const v = (j / t.radial) * Math.PI * 2;
        const y = P.y + rad * (-Math.cos(v) * N.y + Math.sin(v) * B.y);
        if (y < lo) lo = y;
        if (y > hi) hi = y;
      }
    }
  }
  tex.needsUpdate = true;
  r.uStRange.value.set(lo, hi - lo || 1e-3);
}

// ---- shader -----------------------------------------------------------------------------------------------------

const HEAD = /* glsl */ `
uniform sampler2D uStRings;
uniform vec2 uStRange;
float aAlong;
float aAcross;
vec3 stPosition;
vec3 stNormal;
#define ST_ROWS
float stRow;
void stSetup() {
  stRow = position.x;
  int row = int(position.x + 0.5);
  ivec2 at = ivec2((row % ${PER_ROW}) * 3, row / ${PER_ROW} + ST_LINE);
  vec4 c = texelFetch(uStRings, at, 0);
  vec3 n = texelFetch(uStRings, at + ivec2(1, 0), 0).xyz;
  vec3 b = texelFetch(uStRings, at + ivec2(2, 0), 0).xyz;
  float v = position.y * 6.283185307179586;
  stNormal = -cos(v) * n + sin(v) * b;
  stPosition = c.xyz + c.w * stNormal;
  aAlong = (stPosition.y - uStRange.x) / uStRange.y;
  aAcross = atan(stPosition.z, stPosition.x) / 6.283185307179586 + 0.5;
}
#define position stPosition
#define normal stNormal
`;
const DECL = /attribute\s+float\s+(?:aAlong|aAcross)\s*;/g;

function patchOne(material: THREE.Material, rings: StemRings, batched: boolean) {
  if (material.userData.stemRings) return;
  material.userData.stemRings = true;
  patchShader(material, batched ? "stem-rings-b" : "stem-rings", (shader) => {
    shader.uniforms.uStRings = rings.uStRings;
    shader.uniforms.uStRange = rings.uStRange;
    // in a garden batch (stemBatch.ts) the plants' rings lie one under another: start at this plant's line
    shader.vertexShader = `#define ST_LINE ${batched ? "sbRow" : "0"}\n` + HEAD + shader.vertexShader.replace(DECL, "").replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m}\n  stSetup();`);
  });
}

/**
 * Draws a stem material from a template + ring texture. Call after every other patch. Also makes the shadow
 * material if the part has none (three's own would draw the template's raw positions).
 */
export function applyStemRings(pm: { material: THREE.Material; mix: THREE.Material | null; halo: THREE.Material | null; disposables: { dispose: () => void }[] }, rings: StemRings, batched = false) {
  if (!pm.material.userData.dsDepth) {
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: pm.material.side });
    pm.material.userData.dsDepth = depth;
    pm.disposables.push(depth);
  }
  for (const m of [pm.material, pm.mix, pm.halo]) {
    if (!m) continue;
    patchOne(m, rings, batched);
    if (m.userData.dsDepth) patchOne(m.userData.dsDepth, rings, batched);
  }
}
