// Plant thumbnails for the editor's Classification: each preset is rendered once in a small hidden canvas and kept
// as a picture (data URL) for the visit, so the list costs one WebGL context however long it gets.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PlantView, type PlantDriver } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { DEFAULT_SPEC, LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, shapesOf, type PlantSpec } from "../plant/spec";
import { timingOf } from "../plant/growth";
import { shownSpec, useReveal } from "./reveal";
import type { Recipe } from "../lab/labStore";
import { buildPartMaterials, tickMaterials } from "../scene/partMaterial";
import type { PlantMotion } from "../scene/animation";
import { ensureAlong } from "../plant/build";

const cache = new Map<string, string>(); // key → data URL
const views = new Map<PlantSpec, { at: THREE.Vector3; turn: THREE.Quaternion; near: number; far: number }>(); // from where each plant's picture was taken
const SIZE = 168; // px, 2× the 84 px tile
const FRAMES = 12; // let materials and textures settle before the snapshot

/** True while something is being dragged (a slider, the plant): the pictures wait, so they never make it stutter. */
function useBusy() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let timer = 0;
    const down = () => { clearTimeout(timer); setBusy(true); };
    const up = () => { clearTimeout(timer); timer = window.setTimeout(() => setBusy(false), 600); };
    addEventListener("pointerdown", down, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
    return () => { clearTimeout(timer); removeEventListener("pointerdown", down, true); removeEventListener("pointerup", up, true); removeEventListener("pointercancel", up, true); };
  }, []);
  return busy;
}

/** Points the camera at the plant's bounds: a 3/4 view from slightly above. */
function fitCamera(camera: THREE.Camera, obj: THREE.Object3D, margin = 1.1) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const cam = camera as THREE.PerspectiveCamera;
  const r = Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5 || 0.5;
  const dist = (r / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * margin;
  const dir = new THREE.Vector3(0.45, 0.3, 0.84).normalize();
  cam.position.copy(center).addScaledVector(dir, dist);
  cam.near = dist / 100; cam.far = dist * 10; cam.updateProjectionMatrix();
  cam.lookAt(center);
}

/** Renders the plant, fits the camera to its bounds, waits for materials to settle, then hands back the picture. */
function Shot({ spec, onShot }: { spec: PlantSpec; onShot: (url: string) => void }) {
  const { camera, gl } = useThree();
  const group = useRef<THREE.Group>(null);
  const n = useRef(0);
  useFrame(() => {
    n.current += 1;
    if (n.current === 3 && group.current) {
      fitCamera(camera, group.current);
      const c = camera as THREE.PerspectiveCamera;
      views.set(spec, { at: c.position.clone(), turn: c.quaternion.clone(), near: c.near, far: c.far });
    }
    if (n.current === FRAMES) onShot(gl.domElement.toDataURL("image/png"));
  });
  return <group ref={group}><PlantView spec={spec} /></group>;
}

/** The key of one of the player's flowers: it changes when the flower is edited, so its picture is made again. */
export const plantKey = (f: { id: string; spec: PlantSpec }) => `${f.id}:${JSON.stringify(f.spec).length}`;

/** Thumbnails for `items` (keyed by `key`), filled in one by one; `size` px on a side. */
export function usePlantThumbs(items: { key: string; spec: PlantSpec }[], size = SIZE) {
  const [, bump] = useState(0);
  const busy = useBusy();
  // Seedling only (reveal.ts): the pictures show the seedling; a key of their own, so switching keeps both sets
  const seedling = useReveal((s) => s.seedling);
  const k = (key: string) => `${key}${seedling ? ":seedling" : ""}${size === SIZE ? "" : `@${size}`}`;
  const todo = items.filter((it) => !cache.has(k(it.key)));
  const first = todo[0];
  const next = first && { key: k(first.key), spec: shownSpec(first.spec, seedling) };
  // Portalled to <body>, outside the zoomed editor UI, so the picture is always SIZE pixels.
  const baker = next ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas key="baker" frameloop={busy ? "never" : "always"} gl={{ preserveDrawingBuffer: true, alpha: true }} dpr={1} style={{ width: size, height: size }} camera={{ fov: 36 }}>
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <Shot key={next.key} spec={next.spec} onShot={(url) => { cache.set(next.key, url); bump((v) => v + 1); }} />
      </Canvas>
    </div>,
    document.body,
  ) : null;
  return { thumb: (key: string) => cache.get(k(key)), baker };
}

/** Pictures of Looks: a ball of each one's real material (owner, 2026-12-13: "material balls will do, no need to render the
 *  plant"). The same pipeline as a flower part; one small canvas for all of them, a few frames each. */
const BALL = ensureAlong(new THREE.SphereGeometry(0.09, 48, 32), "y");
BALL.computeBoundingSphere();
const STILL: PlantMotion = { stemSway: 0, stemGlitch: 0, stemGlitchBlock: 0.4, stemSpeed: 0.5, stemLength: 1, whole: { glitch: 0, glitchBlock: 0.4, speed: 0.5 } };
const buffer = new THREE.Vector2();
function BallShot({ look, onShot }: { look: Recipe; onShot: (url: string) => void }) {
  const gl = useThree((s) => s.gl);
  const n = useRef(0);
  const mats = useMemo(() => buildPartMaterials(
    look.a.material,
    { color: "#e98bb0", roughness: 0.55, paint: look.a.color, size: 0.18, bounds: BALL.boundingSphere!, haloGeometry: BALL },
    { spec: { ...DEFAULT_SPEC.parts.petals.animation, type: "none" }, part: "petals", kind: "blob", size: 0.18, plant: STILL, follow: false },
    look.mix,
  ), [look]);
  useEffect(() => () => mats.disposables.forEach((d) => d.dispose()), [mats]);
  useFrame((state) => {
    state.gl.getDrawingBufferSize(buffer);
    tickMaterials([mats], 0, buffer);
    if (++n.current === 5) onShot(gl.domElement.toDataURL("image/jpeg", 0.92));
  });
  return (
    <group rotation={[0.35, -0.5, 0]}>
      <mesh geometry={BALL} material={mats.material} />
      {mats.mix && <mesh geometry={BALL} material={mats.mix} renderOrder={1} />}
      {mats.halo && <mesh geometry={BALL} material={mats.halo} renderOrder={2} />}
    </group>
  );
}
export function useLookPictures(recipes: Recipe[]) {
  const [, bump] = useState(0);
  const busy = useBusy();
  const keys = useMemo(() => recipes.map((r) => `ball:${r.name}:${JSON.stringify([r.a, r.mix])}`), [recipes]);
  const i = keys.findIndex((k) => !cache.has(k));
  const baker = i >= 0 ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas frameloop={busy ? "never" : "always"} gl={{ preserveDrawingBuffer: true }} dpr={1} style={{ width: SIZE, height: SIZE }} camera={{ position: [0, 0, 0.62], fov: 17.2 }}>
        <color attach="background" args={["#c3cde2"]} />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <BallShot key={keys[i]} look={recipes[i]} onShot={(url) => { cache.set(keys[i], url); bump((v) => v + 1); }} />
      </Canvas>
    </div>,
    document.body,
  ) : null;
  return { pictures: keys.map((k) => cache.get(k)), baker };
}

/** Hovering a Classification tile (owner, 2026-12-09: "the flower itself slowly turns"): a live view of the plant laid
 *  exactly over the tile's picture, framed the same way, turning slowly about its stem (one turn in SPIN_TURN s). Once
 *  it has settled it swaps in for the picture (same view, same angle), then starts turning. Portalled to <body> at the tile's
 *  on-screen rectangle, outside the zoomed editor UI. */
const SPIN_TURN = 9;
function Turning({ onReady }: { onReady: () => void }) {
  const { camera, scene } = useThree();
  const n = useRef(0);
  useFrame((_, dt) => {
    const g = scene.getObjectByName("turning");
    if (!g) return;
    n.current += 1;
    if (n.current === 3) fitCamera(camera, g);
    if (n.current === FRAMES) onReady();
    if (n.current > FRAMES) g.rotation.y += (Math.min(dt, 0.05) * Math.PI * 2) / SPIN_TURN;
  });
  return null;
}
export function TileSpin({ spec: given, rect, onReady }: { spec: PlantSpec; rect: DOMRect; onReady?: () => void }) {
  const spec = shownSpec(given, useReveal((s) => s.seedling));
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(false), [spec]);
  useEffect(() => { if (ready) onReady?.(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return createPortal(
    <div className={ready ? "ed-tile-spin ready" : "ed-tile-spin"} aria-hidden
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}>
      <Canvas gl={{ alpha: true }} camera={{ fov: 36 }}>
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <group name="turning"><PlantView spec={spec} /></group>
        <Turning onReady={() => setReady(true)} />
      </Canvas>
    </div>,
    document.body,
  );
}

/** A live view of a plant that turns slowly, framed to fit it (re-framed whenever the plant changes). Used by the
 *  Material Lab's flower preview (owner, 2026-12-09: "show me a preview when randomizing all parts"). */
function Refit({ spec }: { spec: PlantSpec }) {
  const { camera, scene } = useThree();
  const n = useRef(0);
  useEffect(() => { n.current = 0; }, [spec]);
  useFrame((_, dt) => {
    const g = scene.getObjectByName("preview");
    if (!g) return;
    n.current += 1;
    if (n.current === 3) { const r = g.rotation.y; g.rotation.y = 0; fitCamera(camera, g, 1.45); g.rotation.y = r; } // room for parts swinging round as it turns
    g.rotation.y += (Math.min(dt, 0.05) * Math.PI * 2) / 14;
  });
  return null;
}
export function PlantPreview({ spec }: { spec: PlantSpec }) {
  return (
    <Canvas gl={{ alpha: true }} camera={{ fov: 36 }} dpr={[1, 2]}>
      <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
      <group name="preview"><PlantView spec={spec} /></group>
      <Refit spec={spec} />
    </Canvas>
  );
}

/** A plant of the Gallery's Plants page under the mouse (PlantGallery.tsx): a live view laid exactly over its picture. Its
 *  flowers close and then open again, slowly. `box`: where the picture's whole square lies on screen. */
const CLOSE = 0.9, BLOOM = 3.2; // s
const soft = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };
function Opening({ spec, driver, from, to, onReady }: { spec: PlantSpec; driver: PlantDriver; from: number; to: number; onReady: () => void }) {
  const camera = useThree((s) => s.camera);
  const n = useRef(0), clock = useRef(0);
  useFrame((_, dt) => {
    const v = views.get(spec);
    if (!v) return;
    n.current += 1;
    if (n.current === 1) { // exactly as in its picture
      const c = camera as THREE.PerspectiveCamera;
      c.position.copy(v.at); c.quaternion.copy(v.turn); c.near = v.near; c.far = v.far; c.updateProjectionMatrix();
    }
    if (n.current === FRAMES) onReady();
    if (n.current <= FRAMES || clock.current >= CLOSE + BLOOM) return;
    clock.current += Math.min(dt, 0.05);
    const t = clock.current, open = t < CLOSE ? 1 - soft(t / CLOSE) : soft((t - CLOSE) / BLOOM);
    driver.apply?.(from + (to - from) * open);
  });
  return null;
}
export function PlantBloom({ spec, box, onReady }: { spec: PlantSpec; box: { left: number; top: number; size: number }; onReady: () => void }) {
  const { timing: t } = useMemo(() => timingOf(spec.growth, shapesOf(spec)), [spec]);
  const opens = t.germinate + t.vegetative, to = opens + t.flowering + t.open, from = opens - t.bud * 0.25; // a closed bud … all of them open
  const grown = useMemo<PlantSpec>(() => ({ ...spec, growth: { ...spec.growth, on: true, auto: false, timing: { ...t, hold: true }, day: to, underground: false } }), [spec, t, to]);
  const driver = useMemo<PlantDriver>(() => ({ day: to }), [to]);
  const [ready, setReady] = useState(false);
  return (
    <div className={ready ? "ed-tile-spin bloom ready" : "ed-tile-spin bloom"} aria-hidden style={{ left: box.left, top: box.top, width: box.size, height: box.size }}>
      <Canvas gl={{ alpha: true }} camera={{ fov: 36 }} dpr={[1, 2]}>
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <PlantView spec={grown} driver={driver} />
        <Opening spec={spec} driver={driver} from={from} to={to} onReady={() => { setReady(true); onReady(); }} />
      </Canvas>
    </div>
  );
}
