// The garden's petals, leaves and centers without the points nobody can see (2026-12-14, a garden of many kinds was
// slow: about 50 of its 70 ms per picture went into points, not pixels). meshoptimizer takes points away as long as the
// surface stays within SLACK of where it was; it only drops points, so everything stored on the kept ones still holds.
// The same mesh at any zoom: this is not a level of detail by distance.
import * as THREE from "three";
import { MeshoptSimplifier as S } from "three/addons/libs/meshopt_simplifier.module.js";

/** How far the surface may move, m in the plant's own size, and at most this share of the part. */
const SLACK = 0.0004, SHARE = 0.01;
/** Points are also kept along a part (base → tip, edge → edge), so it still bends, curls and shades smoothly where the shader moves it. */
const ALONG = 0.1, ACROSS = 0.025;
const NORMAL = 0.004, COLOR = 0.002;

export const lean = { on: true };
let ready = false;
void S.ready.then(() => { ready = true; });

/** Fewer triangles on the same points. Left as it is when there is nothing to gain. */
export function leanGeometry(g: THREE.BufferGeometry) {
  const { position, normal, aAlong, aAcross, color } = g.attributes, index = g.index;
  if (!lean.on || !ready || !S.supported || !index || !normal || !aAlong || index.count < 300 || g.groups.length || g.morphAttributes.position) return;
  const n = position.count, P = new Float32Array(n * 3), A = new Float32Array(n * 7);
  for (let i = 0; i < n; i++) {
    P.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
    const u = aAlong.getX(i), v = aAcross ? aAcross.getX(i) : 0;
    A.set([normal.getX(i), normal.getY(i), normal.getZ(i), u * u, 4 * v * (1 - v), color ? color.getX(i) : 0, color ? color.getY(i) : 0], i * 7);
  }
  const size = S.getScale(P, 3);
  if (!(size > 0)) return;
  const weights = [NORMAL, NORMAL, NORMAL, ALONG, ACROSS, COLOR, COLOR].map((w) => w / size);
  const [kept] = S.simplifyWithAttributes(new Uint32Array(index.array), P, 3, A, 7, weights, null, 0, Math.min(SLACK / size, SHARE));
  if (kept.length && kept.length < index.count * 0.9) g.setIndex(new THREE.BufferAttribute(n > 65535 ? kept : new Uint16Array(kept), 1));
}
