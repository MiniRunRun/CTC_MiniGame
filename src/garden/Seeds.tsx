// Seeds 种子 (owner, 2026-12-11: "种下去种子要能让 user 看到大概位置"): plants are sown as seeds now, so until a
// seed sprouts its spot is marked on the ground: a small patch of dark, turned soil with a pale seed on it. It
// shrinks away as the shoot comes up (the last SPROUT_FADE of germination). One InstancedMesh for the whole garden.
import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { timingOf, useGarden } from "./gardenStore";

const SOIL = new THREE.Color("#5a4632");
const SEED = new THREE.Color("#e8dcc0");
/** Share of the germination time, at its end, over which the mark shrinks away. */
const SPROUT_FADE = 0.3;

export default function Seeds() {
  const plants = useGarden((s) => s.plants);
  const kinds = useGarden((s) => s.kinds);
  const env = useGarden((s) => s.env);
  const day = useGarden((s) => Math.floor(s.day * 8) / 8);
  const marks = useMemo(() => {
    const out: { x: number; z: number; k: number; rot: number; scale: number }[] = [];
    const st = { kinds, env };
    for (const p of plants) {
      if (!kinds[p.kind]) continue;
      // a seed that never comes up (fate "dud", gardenStore startGrowth) holds short of sprouting: its mark goes then
      const g = p.fate === "dud" && p.endAge !== undefined ? p.endAge : timingOf(st, p).germinate, age = day - p.sowDay;
      if (age >= g - (p.fate === "dud" ? 0.01 : 0)) continue;
      const left = (g - Math.max(0, age)) / Math.max(1e-6, g * SPROUT_FADE);
      out.push({ x: p.x, z: p.z, k: Math.min(1, left), rot: p.rot, scale: p.scale });
    }
    return out;
  }, [plants, kinds, env, day]);
  const cap = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, marks.length * 2))));
  const geo = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 14), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), []);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.raycast = () => {}; // the brush paints through it
    return m;
  }, [geo, mat, cap]);
  useLayoutEffect(() => () => mesh.dispose(), [mesh]);
  useLayoutEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let i = 0;
    for (const m of marks) {
      const r = 0.09 * m.scale * m.k;
      // the soil patch: a low disc
      o.position.set(m.x, 0.004, m.z);
      o.rotation.set(0, m.rot, 0);
      o.scale.set(Math.max(1e-4, r), 0.008, Math.max(1e-4, r * 0.85));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i++, SOIL);
      // the seed on it: a small flattened oval
      o.position.set(m.x, 0.012, m.z);
      o.scale.set(Math.max(1e-4, r * 0.32), 0.012, Math.max(1e-4, r * 0.2));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i++, SEED);
    }
    mesh.count = i;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [marks, mesh]);
  return <primitive object={mesh} />;
}
