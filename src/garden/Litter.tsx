// Litter 残骸 (care as the picture, layer 2, 2026-12-10): a plant that has died, or was pulled with Thin, leaves its
// remains on the ground (fallen stems, dry leaves, a few faded petals). They give the soil nutrients back over ROT_DAYS
// (gardenStore soilStep) and stay until the player sweeps them away with Clean (2026-12-11; they used to rot away).
// Since 2026-12-11 only pulled plants lie here: one that dies stands dry where it was (gardenStore isDryRemains).
// A tended bed stays clean; a neglected one gathers layers of them, so you can tell whose garden it is.
// Drawn as one InstancedMesh of flat boxes for the whole garden, rebuilt when the plants or the (quarter) day change.
import { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { endOf, isLitter, kindInfo, ROT_DAYS, useGarden, type GardenPlant } from "./gardenStore";
import type { PlantSpec } from "../plant/spec";

const DRY_STEM = new THREE.Color("#9c8761");
const DRY_LEAF = new THREE.Color("#86704d");
const DRY_PETAL = new THREE.Color("#b8a58c");
/** What rotting remains turn into before they are gone: a soft soil grey-brown. */
const ROTTEN = new THREE.Color("#6f6556");
/** Days the remains take to settle in (they grow from nothing as the plant goes). */
const SETTLE_DAYS = 1.5;

interface Piece { x: number; z: number; yaw: number; tilt: number; w: number; h: number; d: number; color: THREE.Color }

const hash = (id: number, k: number) => Math.abs(Math.sin(id * 12.9898 + k * 78.233) * 43758.5453) % 1;
let rotNow = 0; // set per plant in piecesOf, so dry() also darkens toward ROTTEN as it rots
const dry = (c: string, to: THREE.Color, k: number) => new THREE.Color(c).lerp(to, k).lerp(ROTTEN, Math.min(1, rotNow * 1.4));

/** The pieces one plant leaves, from its id (the same every time), sized by how far it had grown. */
function piecesOf(p: GardenPlant, kind: PlantSpec, env: Parameters<typeof kindInfo>[1], day: number, out: Piece[]) {
  const t = kindInfo(kind, env).timing;
  const end = endOf({ kinds: { [p.kind]: kind }, env }, p);
  const ageEnd = Math.max(0, end - p.sowDay);
  const grownAt = t.germinate + t.vegetative;
  const frac = Math.max(0.08, Math.min(1, ageEnd / grownAt));
  const settle = Math.min(1, (day - end) / SETTLE_DAYS);
  // rotting (Ecosystem design §8 Decomposition): darker and flatter, then smaller, then gone into the soil
  // they darken and flatten but stay until Clean (2026-12-11: remains are no longer taken away by themselves)
  const rot = Math.max(0, Math.min(0.4, (day - end) / ROT_DAYS));
  const shrink = 1 - Math.max(0, (rot - 0.4) / 0.6) ** 1.5;
  const k = settle * settle * (3 - 2 * settle) * p.scale * shrink; // slow in, slow out
  if (k <= 0.01) return;
  rotNow = rot;
  const h = (i: number) => hash(p.id, i);
  const parts = kind.parts;
  // fallen stems: from the foot outward, the way it fell
  const stemLen = parts.stem.shape.length * frac;
  const stems = 1 + Math.round(2 * frac);
  for (let i = 0; i < stems; i++) {
    const L = stemLen * (0.45 + 0.5 * h(i + 1)) * k, a = h(i + 10) * Math.PI * 2;
    out.push({ x: p.x + Math.cos(a) * L * 0.5, z: p.z + Math.sin(a) * L * 0.5, yaw: -a, tilt: (h(i + 20) - 0.5) * 0.2,
      w: L, h: 0.007 * k, d: 0.012 * (0.6 + frac) * k, color: dry(parts.stem.shape.color, DRY_STEM, 0.7) });
  }
  // dry leaves scattered round the foot
  const leaves = Math.round(2 + 4 * frac), spread = 0.05 + 0.18 * frac;
  for (let i = 0; i < leaves; i++) {
    const a = h(i + 30) * Math.PI * 2, r = spread * Math.sqrt(h(i + 40)), s = (0.04 + 0.05 * h(i + 50)) * Math.sqrt(frac) * k;
    out.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, yaw: h(i + 60) * Math.PI * 2, tilt: (h(i + 70) - 0.5) * 0.4,
      w: s, h: 0.004 * k, d: s * 0.55, color: dry(parts.leaves.shape.color, DRY_LEAF, 0.6 + 0.2 * h(i + 80)) });
  }
  // a few faded petals, if it had flowered
  if (ageEnd > grownAt && parts.petals.shape.count > 0) {
    for (let i = 0; i < 5; i++) {
      const a = h(i + 90) * Math.PI * 2, r = (spread + 0.08) * Math.sqrt(h(i + 100)), s = (0.022 + 0.02 * h(i + 110)) * k;
      out.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, yaw: h(i + 120) * Math.PI * 2, tilt: 0,
        w: s, h: 0.003 * k, d: s * 0.8, color: dry(parts.petals.shape.color, DRY_PETAL, 0.45) });
    }
  }
}

export default function Litter() {
  const plants = useGarden((s) => s.plants);
  const kinds = useGarden((s) => s.kinds);
  const env = useGarden((s) => s.env);
  const day = useGarden((s) => Math.floor(s.day * 4) / 4);
  const pieces = useMemo(() => {
    const out: Piece[] = [];
    const st = { kinds, env, plants };
    for (const p of plants) if (isLitter(st, p, day)) piecesOf(p, kinds[p.kind], env, day, out);
    return out;
  }, [plants, kinds, env, day]);
  // capacity in steps of powers of two, so the mesh is rebuilt only now and then
  const cap = Math.max(64, 2 ** Math.ceil(Math.log2(Math.max(1, pieces.length))));
  const geo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), []);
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
    pieces.forEach((q, i) => {
      o.position.set(q.x, q.h / 2 + 0.001, q.z);
      o.rotation.set(0, q.yaw, q.tilt);
      o.scale.set(Math.max(1e-4, q.w), Math.max(1e-4, q.h), Math.max(1e-4, q.d));
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, q.color);
    });
    mesh.count = pieces.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [pieces, mesh]);
  return <primitive object={mesh} />;
}
