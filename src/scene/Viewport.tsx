// The 3D preview: camera, lights, ground and orbit controls.
// The plant itself is built in Plant.tsx from the settings in the store.
import { useEffect } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import Plant from "./Plant";
import Effects from "./Effects";
import { usePlant } from "../state/store";

/**
 * Growing State: a fixed time-lapse camera (like the reference videos and VegetationGeneratorThreeJS): framed on the
 * finished plant, seen from the side, and left there, so the plant visibly grows into the frame. It is set when
 * growth is switched on (or the plant's height changes), and the default view comes back when it is switched off.
 * The player can still orbit and zoom in to the seed.
 */
function TimeLapseCamera({ growing, height }: { growing: boolean; height: number }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  useEffect(() => {
    if (!controls) return;
    if (growing) {
      const aim = height * 0.5;
      const dist = Math.max(0.35, height * 2.1);
      controls.target.set(0, aim, 0);
      camera.position.set(dist * 0.42, aim + dist * 0.18, dist * 0.9);
    } else {
      controls.target.set(0, height * 0.9, 0);
      camera.position.set(0.9, 1.45, 1.6);
    }
    controls.update();
  }, [growing, height, camera, controls]);
  return null;
}

export default function Viewport() {
  // Aim the camera around the upper part of the stem, where the flower is.
  const stemLength = usePlant((s) => s.spec.parts.stem.shape.length);
  // Scene settings: background color and whether to show the ground (hide it for a clean, graphic image).
  const scene = usePlant((s) => s.spec.scene);
  const effectOn = usePlant((s) => s.spec.effect.mode !== "none");
  // Growing State: fixed time-lapse camera; see-through soil shows the seed and roots.
  const growing = usePlant((s) => s.spec.growth.on);
  const seeSoil = usePlant((s) => s.spec.growth.on && s.spec.growth.underground);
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

      <TimeLapseCamera growing={growing} height={stemLength} />
      <OrbitControls makeDefault minDistance={growing ? 0.02 : 0.25} maxDistance={6} enablePan={false} />
    </Canvas>
  );
}
