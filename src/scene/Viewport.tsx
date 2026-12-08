// The 3D preview: camera, lights, ground and orbit controls.
// The plant itself is built in Plant.tsx from the settings in the store.
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows } from "@react-three/drei";
import Plant from "./Plant";
import Effects from "./Effects";
import PhotoPost from "./PhotoPost";
import { applySoil, makeGroundGeometry } from "./ground";
import { makeGrass } from "./grass";
import { GRASS_DEFAULT, GRASS_LOOK_DEFAULT, LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, WIND_DEFAULT, type GrassLookSpec } from "../plant/spec";
import { usePlant } from "../state/store";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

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

/** Tufts of grass on the soil (grass.ts), moved by the plant's wind so grass and flower sway together. */
function Grass({ radius, density, look, white }: { radius: number; density: number; look: GrassLookSpec; white: boolean }) {
  const field = useMemo(() => makeGrass(Math.min(radius, 4)), [radius]);
  useEffect(() => () => field.dispose(), [field]);
  useEffect(() => field.setDensity(density), [field, density]);
  useEffect(() => {
    const u = field.uniforms;
    u.uGsH.value = look.height;
    u.uGsW.value = look.width;
    u.uGsCurl.value = look.curl;
    u.uGsTip.value = look.tip;
    u.uGsBase.value.set(look.base);
    u.uGsTipC.value.set(look.tipColor);
    u.uGsDry.value = white ? 0 : look.dry;
    u.uGsRough.value = THREE.MathUtils.lerp(0.85, 0.3, look.gloss);
    u.uGsGlow.value = look.glow * 1.5 * (white ? 0.4 : 1);
    u.uGsWhite.value = white ? 1 : 0;
  }, [field, look, white]);
  const anim = usePlant((s) => s.spec.plantAnimation);
  useFrame((state) => {
    const wind = anim.wind ?? WIND_DEFAULT.wind;
    const dir = THREE.MathUtils.degToRad(anim.windDir ?? WIND_DEFAULT.windDir);
    const u = field.uniforms;
    u.uWdAmt.value = wind;
    u.uWdDir.value.set(Math.cos(dir), 0, Math.sin(dir));
    // Same clock as the plant's wind (animation.ts: material.userData.windSpeed), so the gust wave lines up.
    u.uWdTime.value = state.clock.elapsedTime * (0.4 + 1.6 * (anim.windSpeed ?? WIND_DEFAULT.windSpeed));
  });
  return <primitive object={field.mesh} />;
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
function SceneLights({ white, cinema, dark, warm }: { white: boolean; cinema: boolean; dark: number; warm: number }) {
  const shadow = {
    castShadow: true,
    "shadow-mapSize": [2048, 2048] as [number, number],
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
        <SoftEnvironment intensity={0.15} />
        <hemisphereLight args={["#e8f0ff", white ? "#e6e6e6" : "#56664a", 0.45]} />
        <directionalLight position={[3, 5, 3]} color="#fff3e2" intensity={1.6} {...shadow} />
        <directionalLight position={[-2, 3, -3]} color="#ffe6c8" intensity={0.7} />
        <directionalLight position={[-3, 1.5, 2]} color="#d6e4ff" intensity={0.3} />
      </>
    );
  const fill = 1 - dark; // what is left of the light from all around
  return (
    <>
      {/* A little environment stays: glossy parts still need something to reflect. */}
      <SoftEnvironment intensity={lerp(0.01, 0.12, fill)} />
      <hemisphereLight args={["#9fb4d8", white ? "#d0d0d0" : "#2a3324", lerp(0.02, 0.3, fill)]} />
      <directionalLight position={[3.2, 2.2, 2.2]} color={mixColor("#fff3e2", "#ffbe7a", warm)} intensity={lerp(2.0, 3.0, dark)} {...shadow} />
      <directionalLight position={[-2.2, 2.4, -3]} color={mixColor("#ffe6c8", "#ffb066", warm)} intensity={1.1} />
      <directionalLight position={[-3, 1.2, 1.8]} color={mixColor("#d6e4ff", "#7f9fff", warm)} intensity={lerp(0.45, 0.12, dark)} />
    </>
  );
}

export default function Viewport() {
  // Aim the camera around the upper part of the stem, where the flower is.
  const stemLength = usePlant((s) => s.spec.parts.stem.shape.length);
  // Scene settings: background color and whether to show the ground (hide it for a clean, graphic image).
  const scene = usePlant((s) => s.spec.scene);
  // White world 全白: ground, grass, backdrop and haze all white; only the plant keeps its colors.
  const white = scene.world === "white";
  const cinema = scene.light === "cinema";
  const background = white ? "#ffffff" : scene.background;
  const effectOn = usePlant((s) => s.spec.effect.mode !== "none");
  // Photo look: only when every part is a realistic material (looks, Dream and Glitch set their own final colors).
  const photoOn = usePlant(
    (s) => !effectOn && s.spec.scene.photo !== false && Object.values(s.spec.parts).every((p) => p.material.type === "natural" || p.material.type === "pearl"),
  );
  // Growing State: fixed time-lapse camera; see-through soil shows the seed and roots.
  const growing = usePlant((s) => s.spec.growth.on);
  const seeSoil = usePlant((s) => s.spec.growth.on && s.spec.growth.underground);
  // Realistic materials get real soil (ground.ts): relief, a mound at the stem, a procedural soil shader, real
  // shadows from the key light (AO in the photo look does the contact darkening). Stylized ones keep the flat disc.
  const realistic = usePlant((s) => !effectOn && Object.values(s.spec.parts).every((p) => p.material.type === "natural" || p.material.type === "pearl"));
  const groundGeo = useMemo(() => makeGroundGeometry(photoOn ? 14 : 1.5), [photoOn]);
  const soil = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: seeSoil, opacity: seeSoil ? 0.6 : 1, depthWrite: true });
    applySoil(m, white ? 1 : 0);
    return m;
  }, [seeSoil]); // white is set by the effect below, without a recompile
  useEffect(() => {
    soil.userData.soilWhite.value = white ? 1 : 0;
  }, [soil, white]);
  useEffect(() => () => groundGeo.dispose(), [groundGeo]);
  useEffect(() => () => soil.dispose(), [soil]);
  return (
    <Canvas camera={{ position: [0.9, 1.45, 1.6], fov: 40 }} shadows dpr={[1, 2]}>
      <color attach="background" args={[background]} />
      <SceneLights white={white} cinema={cinema} dark={scene.lightDark ?? LIGHT_DARK_DEFAULT} warm={scene.lightWarm ?? LIGHT_WARM_DEFAULT} />

      <Plant />

      {scene.ground && realistic && <mesh geometry={groundGeo} material={soil} receiveShadow />}
      {scene.ground && realistic && scene.grassOn !== false && (scene.grass ?? GRASS_DEFAULT) > 0 && (
        <Grass
          radius={photoOn ? 4 : 1.45}
          density={scene.grass ?? GRASS_DEFAULT}
          look={scene.grassLook ?? GRASS_LOOK_DEFAULT}
          white={white}
        />
      )}
      {/* Stylized looks: the flat disc with a soft contact shadow under the plant. */}
      {scene.ground && !realistic && (
        <>
          <ContactShadows position={[0, 0, 0]} opacity={0.5} scale={4} blur={2.5} far={2} />
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.001, 0]}>
            <circleGeometry args={[1.5, 64]} />
            {seeSoil ? (
              <meshStandardMaterial color={white ? "#f0f0f0" : "#5a4632"} transparent opacity={0.35} depthWrite={false} />
            ) : (
              <meshStandardMaterial color={white ? "#f2f2f2" : "#2c3a2c"} />
            )}
          </mesh>
        </>
      )}

      {effectOn && <Effects />}
      {photoOn && <PhotoPost garden={!white && scene.backdrop !== "plain"} background={background} vignette={white ? 0.2 : 1} cinema={cinema ? (scene.lightDark ?? LIGHT_DARK_DEFAULT) : 0} />}

      <TimeLapseCamera growing={growing} height={stemLength} />
      <OrbitControls makeDefault minDistance={growing ? 0.02 : 0.25} maxDistance={6} enablePan={false} />
    </Canvas>
  );
}
