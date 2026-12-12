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

/** Shading for mounds: white like the bed where flat, cooler grey on slopes turned from the sun, so the relief reads
 *  on the white garden; flat ground is not drawn (the bed shows through). */
export function moundMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(0.5, 0.707, 0.5) } },
    vertexShader: `
      varying vec3 vN; varying float vY;
      void main() { vN = normal; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uSun; varying vec3 vN; varying float vY;
      void main() {
        if (vY < 0.003) discard;
        vec3 n = normalize(vN);
        float lit = clamp(dot(n, uSun) / uSun.y, 0.0, 1.0);
        vec3 c = mix(vec3(0.66, 0.71, 0.80), vec3(1.0), pow(lit, 1.6));
        c *= 1.0 - 0.22 * clamp((1.0 - n.y) * 3.0, 0.0, 1.0); // any slope a little grey, so the relief reads from the sunny side too
        gl_FragColor = vec4(c, 1.0);
      }`,
    toneMapped: false,
  });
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
