// Shapes and vines in the garden (owner, 2026-12-09; reference: VegetationGeneratorThreeJS):
//   Shape tool  click the ground (or a shape, to stack) to place the chosen shape: white, matte, casting shadows
//   Vine tool   drag over the shapes or the ground: the chosen Construct plant grows along the stroke as a vine,
//               branches creeping over the surface and hanging off its edges (vine.ts), drawn with the plant's own
//               stem, leaves and flowers (plant/vineLayout.ts → PlantView, so Lab looks, batching and wind work).
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { flushSync, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { useGarden, type GardenVine } from "./gardenStore";
import { propGeometry, propMatrix, type GardenProp } from "./props";
import { growVine } from "./vine";
import { swayOf } from "../plant/environment";
import type { PlantSpec } from "../plant/spec";

const PROP_MAT = new THREE.MeshStandardMaterial({ color: "#f2f2f0", roughness: 0.9 });

function Prop({ p, register }: { p: GardenProp; register: (m: THREE.Mesh | null, id: number) => void }) {
  const ref = useRef<THREE.Mesh>(null);
  useEffect(() => {
    const m = ref.current!;
    propMatrix(p, m.matrix);
    m.matrixWorldNeedsUpdate = true;
    register(m, p.id);
    return () => register(null, p.id);
  }, [p, register]);
  const down = (e: ThreeEvent<PointerEvent>) => {
    const g = useGarden.getState();
    if (e.button !== 0 || g.brush.mode !== "prop") return;
    e.stopPropagation();
    g.addProp(e.point.x, e.point.y, e.point.z); // stack on this shape
  };
  return <mesh ref={ref} geometry={propGeometry(p.type)} material={PROP_MAT} matrixAutoUpdate={false} castShadow receiveShadow onPointerDown={down} />;
}

/** Drawing a vine: a stroke on the shapes or the ground, collected as surface points + normals. */
function VineStroke({ targets }: { targets: React.RefObject<Map<number, THREE.Mesh>> }) {
  const { gl, camera } = useThree();
  const line = useMemo(() => {
    const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: "#2bff5e", depthTest: false }));
    l.renderOrder = 20;
    l.frustumCulled = false;
    return l;
  }, []);
  useEffect(() => {
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), nm = new THREE.Matrix3();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let stroke: number[] | null = null;
    const hit = (e: PointerEvent) => {
      const r = gl.domElement.getBoundingClientRect();
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects([...targets.current!.values()], false)[0];
      if (h?.face) {
        nm.getNormalMatrix(h.object.matrixWorld);
        const n = h.face.normal.clone().applyMatrix3(nm).normalize();
        return [h.point.x, h.point.y, h.point.z, n.x, n.y, n.z];
      }
      const p = ray.ray.intersectPlane(ground, new THREE.Vector3());
      return p ? [p.x, 0, p.z, 0, 1, 0] : null;
    };
    const show = () => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; stroke && i < stroke.length; i += 6) pts.push(new THREE.Vector3(stroke[i] + stroke[i + 3] * 0.01, stroke[i + 1] + stroke[i + 4] * 0.01, stroke[i + 2] + stroke[i + 5] * 0.01));
      line.geometry.setFromPoints(pts);
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || useGarden.getState().brush.mode !== "vine") return;
      const h = hit(e);
      if (!h) return;
      stroke = [...h];
      show();
    };
    const move = (e: PointerEvent) => {
      if (!stroke) return;
      const h = hit(e);
      if (!h) return;
      const n = stroke.length;
      if (Math.hypot(h[0] - stroke[n - 6], h[1] - stroke[n - 5], h[2] - stroke[n - 4]) < 0.015) return;
      stroke.push(...h);
      show();
    };
    const up = () => {
      if (!stroke) return;
      if (stroke.length >= 18) useGarden.getState().addVine(stroke);
      stroke = null;
      show();
    };
    const el = gl.domElement;
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl, camera, targets, line]);
  return <primitive object={line} />;
}

/** One vine: its skeleton (regrown when the shapes change) laid out by PlantView on the garden day. */
function Vine({ v }: { v: GardenVine }) {
  const props = useGarden((s) => s.props);
  const env = useGarden((s) => s.env);
  const skeleton = useMemo(() => growVine(v.stroke, props, v.seed, v.options), [v, props]);
  const driver = useMemo<PlantDriver>(() => ({ day: Math.max(0, useGarden.getState().day - v.sowDay) }), [v.sowDay]);
  const wind = swayOf(env);
  const spec = useMemo<PlantSpec>(
    () => ({
      ...v.spec,
      vine: skeleton,
      plantAnimation: { ...v.spec.plantAnimation, wind: wind * 0.5, windDir: env.windDir },
      growth: { ...v.spec.growth, on: true, auto: false, day: driver.day, underground: false },
    }),
    [v.spec, skeleton, wind, env.windDir, driver],
  );
  useFrame(() => {
    const d = Math.max(0, useGarden.getState().day - v.sowDay);
    if (Math.abs(d - driver.day) < 0.03) return;
    if (driver.apply) flushSync(() => driver.apply!(d));
    else driver.day = d;
  });
  return <PlantView spec={spec} driver={driver} />;
}

/** Vines; drawn inside the garden's batch provider (GardenView Plants), so their parts batch with the plants. */
export function Vines() {
  const vines = useGarden((s) => s.vines);
  const day = useGarden((s) => Math.floor(s.day));
  return <>{vines.filter((v) => day >= v.sowDay - 1).map((v) => <Vine key={v.id} v={v} />)}</>;
}

/** The shapes, and the stroke being drawn. */
export default function Props() {
  const props = useGarden((s) => s.props);
  const targets = useRef(new Map<number, THREE.Mesh>());
  const register = useMemo(() => (m: THREE.Mesh | null, id: number) => { if (m) targets.current.set(id, m); else targets.current.delete(id); }, []);
  return (
    <>
      {props.map((p) => <Prop key={p.id} p={p} register={register} />)}
      <VineStroke targets={targets} />
    </>
  );
}
