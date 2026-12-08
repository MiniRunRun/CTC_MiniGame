// Dust 粉尘 (scatter death, with dissolve.ts): as parts crumble, fine pale dust lifts off them and drifts away on the
// plant's wind, glinting and fading. Stateless — every grain's place is a function of the dissolve progress, so it
// follows Play and the Day slider alike:
//   plant dust  grains sampled once on the stem (its vertices), leaves, flower heads, sepals, buds and fruit, each
//               with its own release point inside that spot's dissolve (the same top-down wave as dissolve.ts);
//               after release it rises and is carried downwind over ~30 % of the dissolve, then fades
//   petal dust  each blown petal sheds a trail: grains released at steps of its own dissolve, left behind upwind
//               and drifting up from where the petal is now
// Drawn as one THREE.Points with a soft round sprite (size in meters, shrinks with distance), a slow shimmer in the
// vertex shader (uTime), no depth write so grains never cut holes in what's behind them.
import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Assembly } from "../plant/assemble";
import type { PlantLayout } from "../plant/layout";

const MAX = 9000;
const PETAL_GRAINS = 24;

/** Seeded random (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Source {
  p: THREE.Vector3; // where it sits on the plant
  release: number; // 0 – 1: how far into this spot's dissolve it lets go
  a: number; // own random
  b: number;
}

const VERT = /* glsl */ `
attribute float aAlpha;
attribute float aSize;
attribute float aRand;
uniform float uScale, uTime;
varying float vAlpha;
varying float vRand;
void main() {
  vec3 p = position;
  // Shimmer: a slow little wander, so the grains never hang frozen.
  p += vec3(sin(uTime * 1.3 + aRand * 40.0), sin(uTime * 1.7 + aRand * 23.0), cos(uTime * 1.1 + aRand * 31.0)) * 0.004;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / max(-mv.z, 0.01);
  vAlpha = aAlpha * (0.75 + 0.25 * sin(uTime * 3.0 + aRand * 60.0)); // twinkle
  vRand = aRand;
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha;
varying float vRand;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.0, length(c)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * (0.85 + 0.3 * vRand), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export default function Dust({ layout, assembly, windAmt, windDir, stemLength }: {
  layout: PlantLayout;
  assembly: Assembly;
  windAmt: number;
  windDir: number; // radians
  stemLength: number;
}) {
  const { size, camera, gl } = useThree();
  const { points, geo, mat } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    geo.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(MAX), 1));
    geo.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(MAX), 1));
    geo.setAttribute("aRand", new THREE.BufferAttribute(new Float32Array(MAX), 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 1 }, uTime: { value: 0 }, uColor: { value: new THREE.Color("#f3ece0") } },
      transparent: true,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, geo, mat };
  }, []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);

  // Point size: pixels per meter at distance 1.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    mat.uniforms.uScale.value = (size.height * gl.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad((cam.fov ?? 40) / 2)));
  }, [mat, size, camera, gl]);
  useFrame((state) => {
    mat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  // Where grains come from: sampled once per plant shape (the decline keeps the plant as it was, so these hold).
  const sources = useMemo<Source[]>(() => {
    const r = rng(11);
    const out: Source[] = [];
    const add = (p: THREE.Vector3, n: number, spread: number) => {
      for (let i = 0; i < n; i++)
        out.push({ p: p.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(spread)), release: 0.05 + r() * 0.8, a: r(), b: r() });
    };
    const stem = layout.stemGeometry.getAttribute("position");
    if (stem) {
      const v = new THREE.Vector3();
      for (let i = 0; i < 1600; i++) add(v.fromBufferAttribute(stem, Math.floor(r() * stem.count)), 1, 0.004);
    }
    const t = new THREE.Vector3();
    const from = (list: THREE.Matrix4[], n: number, spread: number) => list.forEach((m) => add(t.setFromMatrixPosition(m), n, spread));
    from(assembly.leaves, 40, 0.06);
    from(assembly.heads, 140, 0.04);
    from(assembly.sepals, 8, 0.02);
    from(assembly.buds, 30, 0.03);
    from(assembly.fruits, 40, 0.04);
    return out;
    // Shapes only: during the decline the layout objects change every day but the plant stands still.
  }, [layout.stemGeometry.getAttribute("position")?.count, assembly.leaves.length, assembly.heads.length, assembly.fruits.length, assembly.buds.length, stemLength]);

  // Place the grains for the current dissolve.
  useEffect(() => {
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    const alpha = geo.getAttribute("aAlpha") as THREE.BufferAttribute;
    const sz = geo.getAttribute("aSize") as THREE.BufferAttribute;
    const rnd = geo.getAttribute("aRand") as THREE.BufferAttribute;
    const wind = new THREE.Vector3(Math.cos(windDir), 0, Math.sin(windDir));
    const side = new THREE.Vector3(-wind.z, 0, wind.x);
    const reach = stemLength * (0.25 + 0.9 * windAmt);
    let n = 0;
    const put = (p: THREE.Vector3, age: number, a: number, b: number, size: number) => {
      if (n >= MAX || age <= 0 || age >= 1) return;
      const e = 1 - Math.pow(1 - age, 2); // quick at first, then drifting slower
      pos.setXYZ(
        n,
        p.x + wind.x * reach * e * (0.6 + 0.8 * a) + side.x * Math.sin(age * 6 + b * 6.28) * 0.03,
        p.y + stemLength * (0.12 + 0.18 * b) * e,
        p.z + wind.z * reach * e * (0.6 + 0.8 * a) + side.z * Math.sin(age * 6 + b * 6.28) * 0.03,
      );
      alpha.setX(n, Math.min(1, age * 8) * (1 - age) * 1.0);
      sz.setX(n, size * (0.6 + 0.8 * b));
      rnd.setX(n, a);
      n++;
    };
    // Plant dust: the same top-down wave as dissolve.ts (local = all·1.8 − (1 − height)·0.8).
    const all = layout.dissolve;
    if (all > 0) {
      for (const s of sources) {
        const hn = THREE.MathUtils.clamp(s.p.y / Math.max(stemLength, 0.01), 0, 1);
        const local = THREE.MathUtils.clamp(all * 1.8 - (1 - hn) * 0.8, 0, 1);
        put(s.p, (local - s.release) / 0.3, s.a, s.b, 0.011);
      }
    }
    // Petal dust: a trail behind each blown petal, released at steps of its own dissolve.
    const g = assembly.gone.petals;
    const t = new THREE.Vector3();
    const back = new THREE.Vector3();
    assembly.petals.forEach((m, i) => {
      const gone = g[i] - Math.floor(g[i]);
      if (gone <= 0) return;
      const seed = Math.floor(g[i]);
      t.setFromMatrixPosition(m);
      for (let k = 0; k < PETAL_GRAINS; k++) {
        const rel = (k + 0.5) / PETAL_GRAINS * 0.9;
        const age = (gone - rel) / 0.35;
        if (age <= 0 || age >= 1) continue;
        const a = ((seed * 7 + k * 13) % 97) / 97, b = ((seed * 3 + k * 29) % 89) / 89;
        // Left behind: the petal flies on faster than its dust.
        back.copy(t).addScaledVector(wind, -reach * 0.5 * age);
        put(back, age, a, b, 0.009);
      }
    });
    geo.setDrawRange(0, n);
    pos.needsUpdate = alpha.needsUpdate = sz.needsUpdate = rnd.needsUpdate = true;
  }, [geo, sources, layout.dissolve, assembly, windAmt, windDir, stemLength]);

  return <primitive object={points} />;
}
