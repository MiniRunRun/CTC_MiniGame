// The ground's surface (Shape tool phase 3, Mound, 2026-12-12): the bed as a 128 × 128 grid lifted to the field's
// height layer. One geometry shared by the shadow-catching floor the pointer hits, the visible mound shading, and
// everything laid on the ground (the Sun / Water / Path overlays, the grass underlay), so they all drape over mounds.
// Built in garden space (x, y, z; no rotation needed), with the plane's own UVs so textures map as on the flat plane.
import { useMemo } from "react";
import * as THREE from "three";
import { GROUND_HALF, useGarden } from "./gardenStore";
import { sampleField } from "./envField";

const SEG = 128;

function heightKey(a: Float32Array | undefined): number {
  if (!a) return 0;
  let h = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 0) h = (h * 31 + i * 7 + Math.round(a[i] * 400)) | 0;
  return h;
}

let cache: { key: number; geo: THREE.BufferGeometry } | null = null;
function build(a: Float32Array | undefined, key: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(GROUND_HALF * 2, GROUND_HALF * 2, SEG, SEG).rotateX(-Math.PI / 2);
  if (a && key) {
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, sampleField(a, pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
  }
  g.computeBoundingSphere();
  return g;
}

/** The ground's geometry now (rebuilt when a mound changes); shared, so don't dispose it. */
export function useGroundGeometry(): THREE.BufferGeometry {
  const key = useGarden((s) => heightKey(s.field.height));
  const geo = useMemo(() => {
    if (cache && cache.key === key) return cache.geo;
    const old = cache;
    cache = { key, geo: build(useGarden.getState().field.height, key) };
    // the old one goes once nobody draws it any more (next frame: every user has switched by then)
    if (old) requestAnimationFrame(() => { if (cache?.geo !== old.geo) old.geo.dispose(); });
    return cache.geo;
  }, [key]);
  return geo;
}

/** Changes whenever a mound does (the height layer is painted in place, so its array stays the same). */
export const useGroundKey = () => useGarden((s) => heightKey(s.field.height));

/** Ground height at (x, z) from the store, rounded to the mm, for a view to stand something on it. */
export function useGroundAt(x: number, z: number): number {
  return useGarden((s) => (s.field.height ? Math.round(sampleField(s.field.height, x, z) * 1000) / 1000 : 0));
}

/** Splits the one ground surface between two materials by height (2026-12-12, the "mound glitch"): a mound used to be
 *  drawn twice at the same depth (its own shading plus the transparent shadow-catching floor over it), which
 *  z-fought and showed shadow-acne stripes. Now the raised part (`keep: "raised"`) is a real lit, shadowed surface and
 *  the floor (`keep: "flat"`) leaves it out, so every point is drawn once. */
export function heightMask<T extends THREE.Material>(mat: T, keep: "raised" | "flat"): T {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vGroundY;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGroundY = (modelMatrix * vec4(transformed, 1.0)).y;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGroundY;")
      .replace("void main() {", `void main() {\n  if (vGroundY ${keep === "raised" ? "<" : ">="} ${RAISED.toFixed(4)}) discard;`);
  };
  mat.customProgramCacheKey = () => `heightMask-${keep}`;
  return mat;
}
/** Ground at least this high (m) counts as raised. */
const RAISED = 0.004;

/** Mound material (research: a matte clay / plaster look reads form best on a white scene — high roughness, no
 *  metalness, a faint cool tint so lit slopes stay near the bed's white and turned ones go soft grey). Lit and
 *  shadowed like the rocks; only the raised part is drawn (heightMask). Its shadow pass uses the same mask, so the
 *  flat part never shadows the floor. */
export function moundMaterials(): { surface: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  // a little self-light so ground lit like the flat bed comes out as white as the (unlit) bed; slopes turned from the
  // sun still go grey. At its foot it fades into pure white, so there is no ring where the mound meets the bed.
  const surface = heightMask(new THREE.MeshStandardMaterial({ color: "#f4f6fa", roughness: 0.95, metalness: 0, emissive: "#ffffff", emissiveIntensity: 0.14 }), "raised");
  const mask = surface.onBeforeCompile;
  surface.onBeforeCompile = (sh, r) => {
    mask(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.rgb = mix(vec3(1.0), gl_FragColor.rgb, smoothstep(0.004, 0.06, vGroundY));");
  };
  const depth = heightMask(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), "raised");
  return { surface, depth };
}

/** The mound's sides at the bed's edge (owner, 2026-12-12: "a hill should be closed at the sides"): a wall on each
 *  of the bed's four edges from the bed's top (y = 0) up to the ground there, like the slab's own sides. Null when
 *  nothing is raised at the edge. Dispose it yourself. */
export function buildSkirt(a: Float32Array | undefined): THREE.BufferGeometry | null {
  if (!a) return null;
  const H = GROUND_HALF, pos: number[] = [], idx: number[] = [];
  let any = false;
  // each edge walked from one corner to the next; outward normal implied by the winding (drawn double-sided anyway)
  const edges: [number, number, number, number][] = [[-H, H, H, H], [H, H, H, -H], [H, -H, -H, -H], [-H, -H, -H, H]];
  for (const [x0, z0, x1, z1] of edges) {
    const base = pos.length / 3;
    for (let i = 0; i <= SEG; i++) {
      const t = i / SEG, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      const h = sampleField(a, x, z);
      if (h > 0.003) any = true;
      pos.push(x, 0, z, x, h, z);
    }
    for (let i = 0; i < SEG; i++) {
      const b = base + i * 2;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  if (!any) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}
