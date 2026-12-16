// Lab 3D view: the current experiment on a tray of specimens (petal, leaf, ball, bud) in a 2×2 grid, slowly
// turning, with the View 预览 settings (spin, background) floating over it. Each specimen runs the same material pipeline as a flower part (partMaterial.ts buildPartMaterials:
// material A + Mix layer B + Dream halo), so what you see here is what the flower gets.
import { ENV_SOFT, SoftEnvironment } from "../scene/SceneLights";
import { useEffect, useMemo, useState, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { DEFAULT_SPEC } from "../plant/spec";
import { buildPetalGeometry } from "../plant/petal";
import { buildLeafGeometry } from "../plant/leaf";
import { buildBudGeometry } from "../plant/bud";
import { ensureAlong, type BuildAxis } from "../plant/build";
import { buildPartMaterials, tickMaterials } from "../scene/partMaterial";
import type { AnimKind, PlantMotion } from "../scene/animation";
import { useLab } from "./labStore";
import Effects from "../scene/Effects";
import { ColorPicker, Slider } from "../ui/controls";
import { PlantPreview } from "../play/Thumbs";
import { usePlant } from "../state/store";
import { useDpr } from "../scene/dpr";

interface Specimen {
  name: string;
  geometry: THREE.BufferGeometry;
  axis: BuildAxis;
  kind: AnimKind;
  size: number;
  blade: boolean; // thin double-sided sheet: stood up to face the camera
}

export const STILL: PlantMotion = {
  stemSway: 0,
  stemGlitch: 0,
  stemGlitchBlock: 0.4,
  stemSpeed: 0.5,
  stemLength: 1,
  whole: { glitch: 0, glitchBlock: 0.4, speed: 0.5 },
};

export function makeSpecimens(): Specimen[] {
  const p = DEFAULT_SPEC.parts;
  const petal = { ...p.petals.shape, size: 0.24, curvature: 0.15 };
  const leaf = { ...p.leaves.shape, size: 0.24 };
  return [
    { name: "petal", geometry: ensureAlong(buildPetalGeometry(petal), "x"), axis: "x", kind: "blade", size: 0.24, blade: true },
    { name: "leaf", geometry: ensureAlong(buildLeafGeometry(leaf), "x"), axis: "x", kind: "blade", size: 0.24, blade: true },
    { name: "ball", geometry: ensureAlong(new THREE.SphereGeometry(0.09, 48, 32), "y"), axis: "y", kind: "blob", size: 0.18, blade: false },
    { name: "bud", geometry: ensureAlong(buildBudGeometry(p.sepals.shape, { ...p.petals.shape, size: 0.5 }, p.center.shape), "y"), axis: "y", kind: "blob", size: 0.2, blade: false },
  ];
}

const bufferSize = new THREE.Vector2();

function SpecimenMesh({ s, at }: { s: Specimen; at: [number, number] }) {
  const a = useLab((st) => st.a);
  const mix = useLab((st) => st.mix);
  const anim = useLab((st) => st.animation);
  const spin = useLab((st) => st.spin);
  const group = useRef<THREE.Group>(null);
  const mats = useMemo(() => {
    const vertexColors = s.geometry.hasAttribute("color");
    if (!s.geometry.boundingSphere) s.geometry.computeBoundingSphere();
    return buildPartMaterials(
      a.material,
      { vertexColors, color: vertexColors ? undefined : "#e98bb0", doubleSide: s.blade, roughness: 0.55, paint: a.color, size: s.size, bounds: s.geometry.boundingSphere!, haloGeometry: s.geometry },
      { spec: anim, part: "petals", kind: s.kind, size: s.size, plant: STILL, follow: false },
      mix,
    );
  }, [s, a, mix, anim]);
  useEffect(() => () => mats.disposables.forEach((d) => d.dispose()), [mats]);
  useFrame((state, dt) => {
    state.gl.getDrawingBufferSize(bufferSize);
    tickMaterials([mats], state.clock.elapsedTime, bufferSize);
    if (spin && group.current) group.current.rotation.y += dt * 0.35;
  });
  // Blades grow along +X with their face toward +Y: stand them up (+Y) and turn the face to the camera.
  const inner = s.blade ? new THREE.Euler(0, Math.PI / 2, Math.PI / 2, "YXZ") : new THREE.Euler();
  const y = s.blade ? -s.size * 0.5 : 0;
  return (
    <group position={[at[0], at[1], 0]}>
      <group ref={group}>
        <group rotation={inner} position={[0, y, 0]}>
          <mesh geometry={s.geometry} material={mats.material} />
          {mats.mix && <mesh geometry={s.geometry} material={mats.mix} renderOrder={1} />}
          {mats.halo && <mesh geometry={s.geometry} material={mats.halo} renderOrder={2} />}
        </group>
      </group>
    </group>
  );
}

/** View settings over the 3D tray (they change how you look at the specimens, not the material). The screen
 * effect (Mono / Glitch / Aura) has its own panel section, LabPanel ScreenEffectSection. */
function ViewControls() {
  const spin = useLab((s) => s.spin);
  const background = useLab((s) => s.background);
  const env = useLab((s) => s.env);
  const set = useLab((s) => s.set);
  return (
    <details className="view-controls">
      <summary>View 预览</summary>
      <div className="view-controls-body">
        <button type="button" className="ghost" onClick={() => set({ spin: !spin })}>{spin ? "Stop 停转" : "Spin 旋转"}</button>
        <ColorPicker label="Background 背景" value={background} onChange={(background) => set({ background })} />
        <Slider label="Environment 环境光" value={env} min={0} max={2} step={0.01} format={(v) => `${v.toFixed(2)}×`} onChange={(env) => set({ env })} />
      </div>
    </details>
  );
}

export default function LabView() {
  const dpr = useDpr(2);
  const specimens = useMemo(makeSpecimens, []);
  useEffect(() => () => specimens.forEach((s) => s.geometry.dispose()), [specimens]);
  const background = useLab((s) => s.background);
  const env = useLab((s) => s.env);
  const effect = useLab((s) => s.effect);
  const mono = useLab((s) => s.mono);
  const glitch = useLab((s) => s.glitchFx);
  const aura = useLab((s) => s.aura);
  const fx = useMemo(() => ({ ...DEFAULT_SPEC.effect, mode: effect, mono, glitch, aura }), [effect, mono, glitch, aura]);
  return (
    <div className="lab-view">
      {/* preserveDrawingBuffer: Save reads this canvas for the recipe thumbnail (capture.ts). */}
      <Canvas camera={{ position: [0, 0, 1.3], fov: 40 }} dpr={dpr} gl={{ preserveDrawingBuffer: true }}>
        <color attach="background" args={[background]} />
        {/* The Garden's room light, so Lab looks like the Garden and Metal & Glass have something to reflect (scene/SceneLights.tsx). */}
        <SoftEnvironment intensity={ENV_SOFT * env} />
        <hemisphereLight args={["#ffffff", "#5a6a5a", 1.1]} />
        <directionalLight position={[3, 5, 3]} intensity={1.8} />
        <directionalLight position={[-3, 2, -2]} intensity={0.6} />
        {specimens.map((s, i) => (
          <SpecimenMesh key={s.name} s={s} at={[(i % 2 ? 1 : -1) * 0.17, i < 2 ? 0.17 : -0.17]} />
        ))}
        {effect !== "none" && <Effects settings={fx} />}
        <OrbitControls target={[0, 0, 0]} minDistance={0.3} maxDistance={4} enablePan={false} />
      </Canvas>
      <ViewControls />
      <FlowerPreview />
    </div>
  );
}

/** The flower the Lab sends to (owner, 2026-12-09): a small live preview in the corner, so Send, Random all parts and
 *  Random colors show their result right here. It can be folded away. */
function FlowerPreview() {
  const spec = usePlant((st) => st.spec);
  const [open, setOpen] = useState(true);
  return (
    <div className={open ? "lab-preview open" : "lab-preview"}>
      <button type="button" className="ghost" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Flower preview 花的预览 ▾" : "Flower preview 花的预览 ▸"}
      </button>
      {open && <div className="lab-preview-view"><PlantPreview spec={spec} /></div>}
    </div>
  );
}
