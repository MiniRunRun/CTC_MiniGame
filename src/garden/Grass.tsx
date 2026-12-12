// Wild grass 野草 (owner, 2026-12-12: "the default plane should have wild grass"): low tufts of thin blades over the
// whole bed, a few dry ones among the green, so the white ground reads as a meadow. None grow on a path (envField
// `path`), so paths show as clear strips. One InstancedMesh for every blade; rebuilt only when the paths change.
// Scene → Wild grass turns it off.
import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { GROUND_HALF, useGarden } from "./gardenStore";
import { FIELD_N, sampleField } from "./envField";

// Covers the whole bed (owner, 2026-12-12: "铺满"): a tuft every GAP m on a jittered grid, each wide enough to meet
// its neighbours. 80 × 80 tufts × 8 blades ≈ 51 k instances, one draw call.
const GAP = 0.085; // was 0.1 ("完全铺满")
const SIDE = Math.round((GROUND_HALF * 2) / GAP);
const TUFTS = SIDE * SIDE;
const PER_TUFT = 8;
const GREENS = ["#6f8f4e", "#7d9a55", "#5f7f45", "#8aa463", "#94a86a"].map((c) => new THREE.Color(c));
const DRY = ["#b8ab78", "#a99c6a"].map((c) => new THREE.Color(c));

/** One blade: a thin tapered strip, 1 tall, curving forward; darker at the foot (vertex colors). */
function bladeGeometry(): THREE.BufferGeometry {
  const seg = 4, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, w = 0.016 * (1 - t * 0.92), bend = t * t * 0.25;
    pos.push(-w, t, bend, w, t, bend);
    const c = 0.55 + 0.45 * t;
    col.push(c, c, c, c, c, c);
    if (i < seg) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A steady random number from an integer seed. */
const rnd = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export default function Grass() {
  const on = useGarden((s) => s.grass);
  const path = useGarden((s) => s.field.path);
  // a checksum of the paths, so growing (which bumps the field's version) doesn't rebuild the grass
  const pathSum = useGarden((s) => { const a = s.field.path; let h = 0; if (a) for (let i = 0; i < a.length; i++) h = (h * 31 + Math.round(a[i] * 8)) | 0; return h; });
  const geo = useMemo(bladeGeometry, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide }), []);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, TUFTS * PER_TUFT);
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    m.raycast = () => {}; // the brushes paint through it
    return m;
  }, [geo, mat]);
  useLayoutEffect(() => () => { mesh.dispose(); geo.dispose(); mat.dispose(); }, [mesh, geo, mat]);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let n = 0;
    for (let t = 0; t < TUFTS; t++) {
      const gi = t % SIDE, gj = Math.floor(t / SIDE);
      const cx = -GROUND_HALF + (gi + 0.15 + rnd(t * 3 + 1) * 0.7) * GAP, cz = -GROUND_HALF + (gj + 0.15 + rnd(t * 3 + 2) * 0.7) * GAP;
      if (path && sampleField(path, cx, cz) > 0.3) continue; // nothing grows on a path
      const tall = 0.07 + rnd(t * 3 + 3) * 0.09; // a tuft 7 – 16 cm
      const dry = rnd(t * 7 + 5) < 0.12;
      for (let b = 0; b < PER_TUFT; b++) {
        const k = t * PER_TUFT + b;
        const a = rnd(k * 5 + 1) * Math.PI * 2, r = rnd(k * 5 + 2) * 0.06;
        o.position.set(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
        // leaning outward from the tuft's middle, each its own way
        o.rotation.set(0, a + Math.PI / 2 + (rnd(k * 5 + 3) - 0.5) * 0.8, 0);
        o.rotateX(0.15 + rnd(k * 5 + 4) * 0.5);
        const h = tall * (0.6 + rnd(k * 5 + 5) * 0.6);
        o.scale.set(1 + rnd(k * 7) * 0.6, h, h);
        o.updateMatrix();
        mesh.setMatrixAt(n, o.matrix);
        const pal = dry && b % 2 === 0 ? DRY : GREENS;
        mesh.setColorAt(n, pal[Math.floor(rnd(k * 11) * pal.length)]);
        n++;
      }
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [mesh, path, pathSum]);
  // Under the blades, a grass-green ground (owner: "完全铺满", no white between the tufts); clear on paths, so they
  // stay white strips. One 64 × 64 alpha texture from the path layer.
  const under = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useLayoutEffect(() => () => under.dispose(), [under]);
  useLayoutEffect(() => {
    const d = under.image.data as Uint8Array;
    for (let i = 0; i < FIELD_N * FIELD_N; i++) {
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o = (row * FIELD_N + (i % FIELD_N)) * 4;
      const pv = path ? path[i] : 0;
      d.set([104, 132, 74, Math.round(Math.max(0, Math.min(1, 1 - pv * 2.2)) * 255)], o);
    }
    under.needsUpdate = true;
  }, [under, path, pathSum]);
  if (!on) return null;
  return (
    <>
      <primitive object={mesh} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} receiveShadow raycast={() => null}>
        <planeGeometry args={[GROUND_HALF * 2, GROUND_HALF * 2]} />
        <meshStandardMaterial map={under} transparent depthWrite={false} roughness={0.95} metalness={0} />
      </mesh>
    </>
  );
}
