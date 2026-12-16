// Scene lights shared by the Garden builder (scene/Viewport.tsx) and the Digital Garden (garden/GardenView.tsx).
import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * Soft light from all around (image-based lighting): three's RoomEnvironment (a lit box, generated, nothing to
 * download) prefiltered into an environment map. It fills shadows with soft, slightly directional light and gives
 * glossy parts something to reflect, which flat ambient light can't. Affects Natural / looks (MeshStandard); Pearl,
 * Dream and Glitch light themselves.
 */
/**
 * Environment 环境光: the room light from all around (RoomEnvironment), in Soft light (Garden builder, Lab, Digital
 * Garden). Was 0.15 (owner asked for more, 2026-12-08): stronger fills the shadow side with soft light and gives
 * glossy, metal and glass parts a real room to reflect.
 */
export const ENV_SOFT = 0.55;

export function SoftEnvironment({ intensity }: { intensity: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
      room.dispose();
    };
  }, [gl, scene]);
  // Separate, so a changing intensity (Digital Garden sun) does not rebuild the environment map.
  useEffect(() => {
    scene.environmentIntensity = intensity;
  }, [scene, intensity]);
  return null;
}

const lerp = THREE.MathUtils.lerp;
const mixColor = (a: string, b: string, t: number) => "#" + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

/**
 * The lights. Soft 柔光: daylight from all around (environment + a cool sky / green ground bounce), a warm key "sun"
 * with a soft shadow, a warm light from behind (rims, light through petals) and a faint cool fill, so nothing goes
 * dark. Cinema 电影光 ("stage 3", docs/DECISIONS.md): the fill-everything light is turned almost off (it is what
 * makes AI scenes flat and grey) and the light gets a direction and a temperature: a low warm key from the side
 * (longer shadows, one lit side), a cool fill from the other side, and a warm rim from behind. `dark` = how far the
 * shadow side falls; `warm` = how warm the key / how cool the fill.
 */
/** `env` = Environment 环境光 slider, × the room light (1 = default). */
/** `shadowSize`: the sun's shadow map (default 2048²; Construct 1024², owner 2026-12-16 "editing is slow"). */
export function SceneLights({ white, cinema, dark, warm, env = 1, shadowSize = 2048 }: { white: boolean; cinema: boolean; dark: number; warm: number; env?: number; shadowSize?: number }) {
  const shadow = {
    castShadow: true,
    "shadow-mapSize": [shadowSize, shadowSize] as [number, number],
    "shadow-bias": -0.0004,
    "shadow-normalBias": 0.02,
    "shadow-camera-left": -2,
    "shadow-camera-right": 2,
    "shadow-camera-top": 2,
    "shadow-camera-bottom": -2,
  };
  if (!cinema)
    return (
      <>
        <SoftEnvironment intensity={ENV_SOFT * env} />
        <hemisphereLight args={["#e8f0ff", white ? "#e6e6e6" : "#56664a", 0.45]} />
        <directionalLight position={[3, 5, 3]} color="#fff3e2" intensity={1.6} {...shadow} />
        <directionalLight position={[-2, 3, -3]} color="#ffe6c8" intensity={0.7} />
        <directionalLight position={[-3, 1.5, 2]} color="#d6e4ff" intensity={0.3} />
      </>
    );
  return <CinemaLights white={white} dark={dark} warm={warm} env={env} />;
}


/**
 * Cinema 电影光 ("stage 3"): almost no light from all around, a low warm key from the side with the shadow, a warm
 * rim from behind and a cool fill from the other side. `sun` 0 – 1 scales the key and rim (Digital Garden Sun);
 * `extent` = half-size of the shadow area (and how far out the lights sit).
 */
export function CinemaLights({ white, dark, warm, sun = 1, extent = 2, env = 1, sunDir }: { white: boolean; dark: number; warm: number; sun?: number; extent?: number; env?: number; sunDir?: number }) {
  const fill = 1 - dark; // what is left of the light from all around
  const k = Math.max(1, extent / 2); // lights further out for a bigger area (same directions)
  // The key light comes from `sunDir` (compass degrees, world x = cos, z = sin; the garden's Sun direction) when given,
  // at the same height; else from its fixed corner.
  const a = sunDir === undefined ? 0 : (sunDir * Math.PI) / 180;
  const key: [number, number, number] = sunDir === undefined ? [3.2 * k, 2.2 * k, 2.2 * k] : [Math.cos(a) * 3.88 * k, 2.2 * k, Math.sin(a) * 3.88 * k];
  return (
    <>
      {/* A little environment stays: glossy parts still need something to reflect. */}
      <SoftEnvironment intensity={lerp(0.04, 0.3, fill) * env} />
      <hemisphereLight args={["#9fb4d8", white ? "#d0d0d0" : "#2a3324", lerp(0.02, 0.3, fill)]} />
      <directionalLight
        position={key}
        color={mixColor("#fff3e2", "#ffbe7a", warm)}
        intensity={lerp(2.0, 3.0, dark) * (0.15 + 0.85 * sun)}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
        shadow-camera-far={30 * k}
      />
      <directionalLight position={[-2.2 * k, 2.4 * k, -3 * k]} color={mixColor("#ffe6c8", "#ffb066", warm)} intensity={1.1 * (0.3 + 0.7 * sun)} />
      <directionalLight position={[-3 * k, 1.2 * k, 1.8 * k]} color={mixColor("#d6e4ff", "#7f9fff", warm)} intensity={lerp(0.45, 0.12, dark)} />
    </>
  );
}
