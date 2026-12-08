// The 3D preview: camera, lights, ground and orbit controls.
// The plant itself is built in Plant.tsx from the settings in the store.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import Plant from "./Plant";
import Effects from "./Effects";
import PhotoPost from "./PhotoPost";
import { usePlant } from "../state/store";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Photo look ground: mottled soil and short grass (a tiling canvas texture, seeded so it never changes), instead of
 * one flat color. Drawn once.
 */
function makeGroundTexture() {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#3a3d27";
  g.fillRect(0, 0, S, S);
  const blot = (n: number, rMin: number, rMax: number, colors: string[], alpha: number) => {
    for (let i = 0; i < n; i++) {
      const x = rnd() * S, y = rnd() * S, r = rMin + rnd() * (rMax - rMin);
      g.globalAlpha = alpha * (0.5 + rnd() * 0.5);
      g.fillStyle = colors[Math.floor(rnd() * colors.length)];
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  };
  blot(40, 20, 60, ["#4a4a2c", "#33402a", "#2a3322", "#4d4330"], 0.5); // patches of soil and moss
  blot(900, 0.6, 2.2, ["#5d6b34", "#47562a", "#6f7a3c", "#2b2f1c", "#5a4a34"], 0.8); // grass blades, grit
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(36, 36);
  t.anisotropy = 8;
  return t;
}

/**
 * Soft light from all around (image-based lighting): three's RoomEnvironment (a lit box, generated, nothing to
 * download) prefiltered into an environment map. It fills shadows with soft, slightly directional light and gives
 * glossy parts something to reflect, which flat ambient light can't. Affects Natural / looks (MeshStandard); Pearl,
 * Dream and Glitch light themselves.
 */
function SoftEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
      room.dispose();
    };
  }, [gl, scene, intensity]);
  return null;
}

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
  // Photo look: only when every part is a realistic material (looks, Dream and Glitch set their own final colors).
  const photoOn = usePlant(
    (s) => !effectOn && s.spec.scene.photo !== false && Object.values(s.spec.parts).every((p) => p.material.type === "natural" || p.material.type === "pearl"),
  );
  // Growing State: fixed time-lapse camera; see-through soil shows the seed and roots.
  const growing = usePlant((s) => s.spec.growth.on);
  const seeSoil = usePlant((s) => s.spec.growth.on && s.spec.growth.underground);
  const groundMap = useMemo(makeGroundTexture, []);
  return (
    <Canvas camera={{ position: [0.9, 1.45, 1.6], fov: 40 }} shadows dpr={[1, 2]}>
      <color attach="background" args={[scene.background]} />
      {/* Soft daylight: light from all around (environment) + a cool sky / green ground bounce, a warm key "sun"
          with a soft, finer shadow, a warm light from behind (rims, and light glowing through petals and leaves)
          and a faint cool fill so undersides never go black. */}
      <SoftEnvironment intensity={0.15} />
      <hemisphereLight args={["#e8f0ff", "#56664a", 0.45]} />
      <directionalLight
        position={[3, 5, 3]}
        color="#fff3e2"
        intensity={1.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-2}
        shadow-camera-right={2}
        shadow-camera-top={2}
        shadow-camera-bottom={-2}
      />
      <directionalLight position={[-2, 3, -3]} color="#ffe6c8" intensity={0.7} />
      <directionalLight position={[-3, 1.5, 2]} color="#d6e4ff" intensity={0.3} />

      <Plant />

      {/* Soft shadow under the plant so it feels grounded */}
      {scene.ground && (
        <>
          <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={4} blur={2.5} far={2} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
            {/* Photo look: a wide ground that fades into the haze, so no disc edge shows. */}
            <circleGeometry args={[photoOn ? 14 : 1.5, 64]} />
            {seeSoil ? (
              // Photo look: the see-through soil must write depth, or the photo pass takes it for background.
              <meshStandardMaterial key={photoOn ? "photo" : "flat"} color={photoOn ? "#c9b8a0" : "#5a4632"} map={photoOn ? groundMap : null} transparent opacity={photoOn ? 0.55 : 0.35} depthWrite={photoOn} />
            ) : (
              <meshStandardMaterial key={photoOn ? "photo" : "flat"} color={photoOn ? "#ffffff" : "#2c3a2c"} map={photoOn ? groundMap : null} roughness={0.95} />
            )}
          </mesh>
        </>
      )}

      {effectOn && <Effects />}
      {photoOn && <PhotoPost garden={scene.backdrop !== "plain"} background={scene.background} />}

      <TimeLapseCamera growing={growing} height={stemLength} />
      <OrbitControls makeDefault minDistance={growing ? 0.02 : 0.25} maxDistance={6} enablePan={false} />
    </Canvas>
  );
}
