// The 3D preview: camera, lights, ground and orbit controls.
// The plant itself is built in Plant.tsx from the settings in the store.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import Plant from "./Plant";
import Effects from "./Effects";
import { usePlant } from "../state/store";
import { makeGrower, timingOf } from "../plant/growth";
import { shapesOf } from "../plant/spec";

/**
 * Growing State: as the plant grows (or the day slider jumps), move the camera in or out by the same ratio as the
 * plant's height, keeping the angle and the zoom the player picked. A seed is ~1 cm, a grown plant ~1 m.
 */
function FollowGrowth({ height, aim }: { height: number; aim: number }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const last = useRef({ height, aim });
  useEffect(() => {
    const ratio = height / last.current.height;
    // The camera's offset from the previous aim point (the controls' target may already be moved by its prop).
    const offset = camera.position.clone().sub(new THREE.Vector3(0, last.current.aim, 0)).multiplyScalar(ratio);
    last.current = { height, aim };
    if (!controls || Math.abs(ratio - 1) < 1e-3) return;
    const t = controls.target;
    t.set(0, aim, 0);
    camera.position.copy(t).add(offset);
    controls.update();
  }, [height, aim, camera, controls]);
  return null;
}

export default function Viewport() {
  // Aim the camera around the upper part of the stem, where the flower is.
  const stemLength = usePlant((s) => s.spec.parts.stem.shape.length);
  // Scene settings: background color and whether to show the ground (hide it for a clean, graphic image).
  const scene = usePlant((s) => s.spec.scene);
  const effectOn = usePlant((s) => s.spec.effect.mode !== "none");
  // Growing State: the camera follows the plant's grown height; see-through soil shows the seed and roots.
  const growing = usePlant((s) => s.spec.growth.on);
  const seeSoil = usePlant((s) => s.spec.growth.on && s.spec.growth.underground);
  const growthCam = usePlant((s) => {
    if (!s.spec.growth.on) return 1;
    const g = makeGrower(timingOf(s.spec.growth, shapesOf(s.spec)).timing, s.spec.growth.day, s.spec.parts.stem.shape.length);
    return Math.exp(Math.round(Math.log(Math.max(0.03, g.stemLength)) * 40) / 40); // 2.5% steps: re-render only when it moves a bit
  });
  const aim = stemLength * growthCam * (growing ? 0.6 : 0.9);
  return (
    <Canvas camera={{ position: [0.9, 1.45, 1.6], fov: 40 }} shadows dpr={[1, 2]}>
      <color attach="background" args={[scene.background]} />
      {/* Sky/ground light + key light from above-front + soft fill from the other side,
          so petals read well from any angle (their undersides would otherwise go dark). */}
      <hemisphereLight args={["#ffffff", "#5a6a5a", 1.1]} />
      <directionalLight position={[3, 5, 3]} intensity={1.8} castShadow />
      <directionalLight position={[-3, 2, -2]} intensity={0.6} />

      <Plant />

      {/* Soft shadow under the plant so it feels grounded */}
      {scene.ground && (
        <>
          <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={4} blur={2.5} far={2} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
            <circleGeometry args={[1.5, 64]} />
            {seeSoil ? (
              <meshStandardMaterial color="#5a4632" transparent opacity={0.35} depthWrite={false} />
            ) : (
              <meshStandardMaterial color="#2c3a2c" />
            )}
          </mesh>
        </>
      )}

      {effectOn && <Effects />}

      <FollowGrowth height={stemLength * growthCam} aim={aim} />
      <OrbitControls makeDefault target={[0, aim, 0]} minDistance={growing ? 0.02 : 0.25} maxDistance={6} enablePan={false} />
    </Canvas>
  );
}
