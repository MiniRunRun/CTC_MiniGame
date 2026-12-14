// Pebbles 碎石 (Shape tool, 2026-12-12): small pale stones scattered where the Pebble brush painted (envField `pebble`),
// as many as it is thick. Faceted and white to grey like the rocks, no realistic gravel texture. One InstancedMesh,
// rebuilt only when the pebble layer changes. Each stone has the color its spot was painted with (`pebbleC`; owner,
// 2026-12-14), lighter and darker from stone to stone.
import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { GROUND_HALF, useGarden } from "./gardenStore";
import { FIELD_N, sampleField } from "./envField";
import { spreadCodes } from "./Grass";

const CELL = (GROUND_HALF * 2) / FIELD_N; // 12.5 cm
const PER_CELL = 14; // stones in a cell at full density
const MAX = FIELD_N * FIELD_N * PER_CELL;
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** One stone: a low faceted lump about 1 cm across (scaled per stone). */
function stoneGeometry(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.5, 0); // its faces are separate already
  g.scale(1, 0.5, 0.8).translate(0, 0.12, 0);
  g.computeVertexNormals();
  return g;
}

function pebbleKey(a: Float32Array | undefined, ht?: Float32Array, codes?: Float32Array): number {
  if (!a) return 0;
  let h = 0;
  for (let i = 0; i < a.length; i++) if (a[i] > 0) h = (h * 31 + i * 7 + Math.round(a[i] * 20) + Math.round((ht?.[i] ?? 0) * 200) * 13 + (codes?.[i] ?? 0) * 43) | 0;
  return h;
}

export default function Pebbles() {
  const key = useGarden((s) => pebbleKey(s.field.pebble, s.field.height, s.field.pebbleC));
  const geo = useMemo(stoneGeometry, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.85, metalness: 0 }), []);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, MAX);
    m.count = 0;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.raycast = () => {}; // the brushes paint through them
    return m;
  }, [geo, mat]);
  useLayoutEffect(() => () => { mesh.dispose(); geo.dispose(); mat.dispose(); }, [mesh, geo, mat]);
  useLayoutEffect(() => {
    const { pebble: a, height: ht, pebbleC } = useGarden.getState().field;
    const o = new THREE.Object3D(), c = new THREE.Color(), codes = a && key ? spreadCodes(pebbleC) : pebbleC;
    const tint = new THREE.Color();
    let n = 0;
    if (a && key) {
      for (let cell = 0; cell < FIELD_N * FIELD_N; cell++) {
        const ci = cell % FIELD_N, cj = Math.floor(cell / FIELD_N);
        let near = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const i = ci + di, j = cj + dj;
          if (i >= 0 && j >= 0 && i < FIELD_N && j < FIELD_N) near = Math.max(near, a[j * FIELD_N + i]);
        }
        if (near <= 0) continue;
        tint.setHex(codes[cell] ? codes[cell] - 1 : 0xffffff);
        for (let b = 0; b < PER_CELL; b++) {
          const k = cell * PER_CELL + b;
          const x = -GROUND_HALF + (ci + rnd(k * 5 + 1)) * CELL, z = -GROUND_HALF + (cj + rnd(k * 5 + 2)) * CELL;
          if (rnd(k * 5 + 3) >= sampleField(a, x, z)) continue; // thinning out at the edge
          const s = 0.018 + rnd(k * 5 + 4) ** 2 * 0.04; // mostly small, a few bigger
          o.position.set(x, ht ? sampleField(ht, x, z) : 0, z); // on a mound too
          o.rotation.set((rnd(k * 7) - 0.5) * 0.4, rnd(k * 7 + 1) * Math.PI * 2, (rnd(k * 7 + 2) - 0.5) * 0.4);
          o.scale.setScalar(s);
          o.updateMatrix();
          mesh.setMatrixAt(n, o.matrix);
          const v = 0.78 + rnd(k * 11) * 0.2; // white to light grey, a cool tint
          mesh.setColorAt(n, c.setRGB(v * 0.98, v, v * 1.02).multiply(tint));
          n++;
        }
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [mesh, key]);
  return <primitive object={mesh} />;
}
