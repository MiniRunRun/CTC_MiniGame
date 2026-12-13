// Ground cover 地被 (owner, 2026-12-12): grass the player paints with the Plant tool's Grass brush (Density, Height),
// not a lawn over everything: the ground stays white by default. Abstract blades, thin, long, half see-through and a
// little glossy, each patch in the color it was painted with (Plant → Grass; painting over it replaces the color). The ground's sun and water change them where they stand:
// more water, taller and fuller in color; dry, shorter and paler toward straw; sun, brighter; shade, darker. The wind
// leans them its way and sways them. No life cycle and no spreading: they stay as painted. None on paths.
// One InstancedMesh for every blade, rebuilt only when the grass, paths, ground or color change.
import { useLayoutEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { GROUND_HALF, useGarden } from "./gardenStore";
import { FIELD_N, sampleField, shapeFx, windAt } from "./envField";
import { useGroundGeometry } from "./terrain";

const CELL = (GROUND_HALF * 2) / FIELD_N; // 12.5 cm
const PER_CELL = 36; // blades in a cell at full Density (≈ 2300 / m²; was 16, owner: "can't see the ground from above")
const MAX = FIELD_N * FIELD_N * PER_CELL;
const STRAW = new THREE.Color("#e8dfbf");

/** One blade: a thin tapered strip, 1 tall, curving forward; dim at the foot, bright at the tip (vertex colors). */
function bladeGeometry(): THREE.BufferGeometry {
  const seg = 4, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, w = 0.014 * (1 - t * 0.9), bend = t * t * 0.3;
    pos.push(-w, t, bend, w, t, bend);
    const c = 0.7 + 0.45 * t;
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
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

/** A checksum of what the grass depends on, so it is rebuilt only when one of them changes (growing bumps the
 *  field's version every step without touching these). */
function grassKey(s: ReturnType<typeof useGarden.getState>): string {
  const f = s.field;
  if (!f.grass) return "";
  let h = 0, any = false;
  for (let i = 0; i < f.grass.length; i++) {
    if (f.grass[i] <= 0) continue;
    any = true;
    h = (h * 31 + i * 7 + Math.round(f.grass[i] * 20) * 3 + Math.round(f.grassH[i] * 100) + f.grassC[i] * 43 + Math.round(f.path[i] * 4) * 11
      + Math.round(f.sun[i] / 5) * 13 + Math.round(f.water[i] / 5) * 17 + Math.round(f.windX[i] / 5) * 19 + Math.round(f.windZ[i] / 5) * 23
      // the shapes' shade, moisture and shelter (phase 2) and the ground's height (phase 3)
      + Math.round(shapeFx.sun[i] / 5) * 29 + Math.round(shapeFx.water[i] / 5) * 31 + Math.round(shapeFx.shelter[i] * 10) * 37 + Math.round((f.height?.[i] ?? 0) * 200) * 41) | 0;
  }
  return any ? `${h},${s.env.wind},${s.env.windDir}` : "";
}

/** The painted colors, carried one cell out over bare ground, so the edge of a patch has its own color. */
function spreadCodes(src: Float32Array): Float32Array {
  const out = src.slice();
  for (let i = 0; i < src.length; i++) {
    if (src[i]) continue;
    const ci = i % FIELD_N, cj = Math.floor(i / FIELD_N);
    for (const [di, dj] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const a = ci + di, b = cj + dj;
      if (a >= 0 && b >= 0 && a < FIELD_N && b < FIELD_N && src[b * FIELD_N + a]) { out[i] = src[b * FIELD_N + a]; break; }
    }
  }
  return out;
}

export default function Grass() {
  const key = useGarden(grassKey);
  const groundGeo = useGroundGeometry();
  const wind = useGarden((s) => s.env.wind);
  const geo = useMemo(bladeGeometry, []);
  const time = useMemo(() => ({ value: 0 }), []);
  const mat = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      vertexColors: true, transparent: true, opacity: 0.72, roughness: 0.28, metalness: 0,
      clearcoat: 0.8, clearcoatRoughness: 0.2, side: THREE.DoubleSide, depthWrite: false,
    });
    // a gentle sway, more toward the tip, each blade on its own beat (from where it stands)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uTime;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          float ph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 2.3;
          transformed.z += sin(uTime * 1.7 + ph) * 0.12 * position.y * position.y;
          transformed.x += sin(uTime * 1.3 + ph * 1.7) * 0.004 * position.y;`);
    };
    return m;
  }, [time]);
  const under = useMemo(() => {
    const t = new THREE.DataTexture(new Uint8Array(FIELD_N * FIELD_N * 4), FIELD_N, FIELD_N, THREE.RGBAFormat);
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useLayoutEffect(() => () => under.dispose(), [under]);
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geo, mat, MAX);
    m.count = 0;
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    m.renderOrder = 3;
    m.raycast = () => {}; // the brushes paint through it
    return m;
  }, [geo, mat]);
  useLayoutEffect(() => () => { mesh.dispose(); geo.dispose(); mat.dispose(); }, [mesh, geo, mat]);
  useLayoutEffect(() => {
    const s = useGarden.getState(), f = s.field;
    const o = new THREE.Object3D(), c = new THREE.Color(), axis = new THREE.Vector3();
    const N = FIELD_N, codes = key && f.grass ? spreadCodes(f.grassC) : new Float32Array(N * N);
    // one Color per color in use
    const colors = new Map<number, THREE.Color>();
    const colorAt = (i: number) => {
      const code = codes[i] || 1 + 0x9ee6c8;
      let v = colors.get(code);
      if (!v) colors.set(code, (v = new THREE.Color().setHex(code - 1)));
      return v;
    };
    let n = 0;
    if (key && f.grass) {
      for (let cell = 0; cell < FIELD_N * FIELD_N; cell++) {
        // a neighbour's grass may reach in at the edge, so look at the cell and around it
        const ci = cell % FIELD_N, cj = Math.floor(cell / FIELD_N);
        let near = 0;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const i = ci + di, j = cj + dj;
          if (i >= 0 && j >= 0 && i < FIELD_N && j < FIELD_N) near = Math.max(near, f.grass[j * FIELD_N + i]);
        }
        if (near <= 0) continue;
        const w = windAt(s.env, f, -GROUND_HALF + (ci + 0.5) * CELL, -GROUND_HALF + (cj + 0.5) * CELL);
        const wa = (w.windDir * Math.PI) / 180, lean = Math.min(1, w.wind / 100) * 0.9;
        axis.set(Math.sin(wa), 0, -Math.cos(wa)); // tipping about this leans the blade toward (cos wa, sin wa)
        for (let b = 0; b < PER_CELL; b++) {
          const k = cell * PER_CELL + b;
          const x = -GROUND_HALF + (ci + rnd(k * 5 + 1)) * CELL, z = -GROUND_HALF + (cj + rnd(k * 5 + 2)) * CELL;
          const dens = sampleField(f.grass, x, z);
          if (rnd(k * 5 + 3) >= dens) continue; // soft edges: fewer blades where it thins out
          if (sampleField(f.path, x, z) > 0.3) continue; // nothing grows on a path
          const sun = clamp1(sampleField(f.sun, x, z) / 30), water = clamp1(sampleField(f.water, x, z) / 30);
          const H = sampleField(f.grassH, x, z) / Math.max(0.3, Math.min(1, dens * 1.5)); // undo some of the edge fade
          const h = Math.min(1.5, H) * (0.55 + rnd(k * 5 + 4) * 0.6) * (1 + 0.35 * water) * (1 + 0.15 * sun);
          if (h < 0.01) continue;
          o.position.set(x, f.height ? sampleField(f.height, x, z) : 0, z);
          // leaned with the wind (world space), then facing every way and tipped a little at random
          o.quaternion.setFromAxisAngle(axis, -lean * (0.7 + rnd(k * 7 + 3) * 0.6));
          o.rotateY(rnd(k * 7 + 1) * Math.PI * 2);
          o.rotateX(0.1 + rnd(k * 7 + 2) * 0.35);
          o.scale.set(0.8 + rnd(k * 7 + 4) * 0.6, h, h);
          o.updateMatrix();
          mesh.setMatrixAt(n, o.matrix);
          // the player's color; drier → toward straw and paler, wetter → fuller, sun → brighter, shade → darker
          // where two colors meet, each blade takes one of them (nearer = likelier): they mingle, never turn muddy
          const gi = (x + GROUND_HALF) / CELL - 0.5 + rnd(k * 13 + 5) - 0.5, gj = (z + GROUND_HALF) / CELL - 0.5 + rnd(k * 13 + 9) - 0.5;
          c.copy(colorAt(Math.max(0, Math.min(N - 1, Math.round(gj))) * N + Math.max(0, Math.min(N - 1, Math.round(gi)))));
          if (water < 0) c.lerp(STRAW, -water * 0.7);
          c.offsetHSL(0, water > 0 ? water * 0.12 : 0, sun * 0.08 + (rnd(k * 11) - 0.5) * 0.08);
          mesh.setColorAt(n, c);
          n++;
        }
      }
    }
    // the ground under the grass in the blades' own color (darker), as thick as the grass, so from above no white shows
    // through a full patch; paths stay clear
    const d = under.image.data as Uint8Array;
    for (let i = 0; i < FIELD_N * FIELD_N; i++) {
      const row = FIELD_N - 1 - Math.floor(i / FIELD_N), o2 = (row * FIELD_N + (i % FIELD_N)) * 4;
      const dens = f.grass ? f.grass[i] : 0, onPath = f.path ? f.path[i] : 0;
      const water = clamp1(((f.water[i] ?? 0) + shapeFx.water[i]) / 30), sun = clamp1(((f.sun[i] ?? 0) + shapeFx.sun[i]) / 30);
      c.copy(colorAt(i));
      if (water < 0) c.lerp(STRAW, -water * 0.7);
      c.offsetHSL(0, 0, -0.12 + sun * 0.06);
      c.convertLinearToSRGB();
      const a = key ? Math.max(0, Math.min(1, dens * 1.6)) * Math.max(0, 1 - onPath * 2.5) : 0;
      d.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), Math.round(a * 255)], o2);
    }
    under.needsUpdate = true;
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [mesh, key, under]);
  useFrame((_, dt) => { time.value += dt * (0.4 + Math.min(1, wind / 60)); });
  return (
    <>
      <primitive object={mesh} />
      <mesh geometry={groundGeo} position={[0, 0.002, 0]} receiveShadow raycast={() => null}>
        <meshStandardMaterial map={under} transparent depthWrite={false} roughness={0.6} metalness={0} />
      </mesh>
    </>
  );
}
