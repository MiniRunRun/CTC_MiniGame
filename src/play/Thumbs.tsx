// Plant thumbnails for the editor's Saved Plants: each plant is rendered once in a small hidden canvas and kept
// as a picture (data URL) for the visit, so the list costs one WebGL context however long it gets.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PlantView } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { DEFAULT_SPEC, LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { shownSpec, useReveal } from "./reveal";
import type { Recipe } from "../lab/labStore";
import { buildPartMaterials, tickMaterials } from "../scene/partMaterial";
import type { PlantMotion } from "../scene/animation";
import { ensureAlong } from "../plant/build";
import { useHold } from "./hold";
import { cardDone, makeShaders } from "./prepare";
import { SmoothChange } from "./SceneReady";
import { keepThumb, keptThumb, nameOf, readThumbs, thumbsRead } from "./thumbStore";

const cache = new Map<string, string>(); // key → data URL
const SIZE = 168; // px, 2× the 84 px tile
const AHEAD = 4; // pictures whose plants are made ready at once
export const FRAMES = 12; // let materials and textures settle before the snapshot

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
export function fitCamera(camera: THREE.Camera, obj: THREE.Object3D, margin = 1.1) {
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

/** The screen comes first, its small pictures follow one by one (owner's list, 2026-12-14: "thumbnails take no part in when
 *  the page is loaded"); they begin once the screen has come in. */
const useTurn = () => useHold((s) => s.phase === "still");

/** The little canvas stays once it was needed: a new one for every picture made the page wait until the card had time for it
 *  (up to 2 s after a change of style, 2026-12-14). It goes with its screen. */
function useKept(needed: boolean) {
  const was = useRef(false);
  was.current ||= needed;
  return was.current;
}

/** Renders the plant, fits the camera to its bounds, waits for materials to settle, then hands back the picture. The next
 *  few wait unseen beside it (`on` false), so the driver makes their shaders meanwhile, side by side. */
function Shot({ spec, on, onShot }: { spec: PlantSpec; on: boolean; onShot: (url: string) => void }) {
  const { camera, gl, scene } = useThree();
  const group = useRef<THREE.Group>(null);
  const n = useRef(0), made = useRef(false), ready = useRef<(() => boolean) | null>(null), done = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    ready.current = makeShaders(gl, scene, camera as THREE.PerspectiveCamera, group.current!);
  }, [gl, camera, scene]);
  useFrame(() => {
    made.current ||= !!ready.current?.();
    if (group.current) group.current.visible = on && made.current;
    if (!on || !made.current) return;
    n.current += 1;
    if (n.current === 3 && group.current) fitCamera(camera, group.current);
    // read once the card is done with it: before that the whole page would wait
    if (n.current === FRAMES) done.current = cardDone(gl);
    else if (done.current?.()) { done.current = null; onShot(gl.domElement.toDataURL("image/png")); }
  });
  return <group ref={group}><PlantView spec={spec} /></group>;
}

/** The key of one of the player's flowers: it changes when the flower is edited, so its picture is made again. */
export const plantKey = (f: { id: string; spec: PlantSpec }) => `${f.id}:${nameOf(f.spec)}`;

/** Thumbnails for `items` (keyed by `key`), filled in one by one. `passing`: a plant that is being changed; its picture is
 *  not kept for the next visit. */
export function usePlantThumbs(items: { key: string; spec: PlantSpec; passing?: boolean }[]) {
  const [, bump] = useState(0);
  const busy = useBusy();
  // Seedling only (reveal.ts): the pictures show the seedling; a key of their own, so switching keeps both sets
  const seedling = useReveal((s) => s.seedling);
  const k = (key: string) => (seedling ? key + ":seedling" : key);
  useEffect(() => { if (!thumbsRead()) void readThumbs.then(() => bump((v) => v + 1)); }, []);
  if (thumbsRead()) for (const it of items) if (!cache.has(k(it.key))) { const url = keptThumb(shownSpec(it.spec, seedling)); if (url) cache.set(k(it.key), url); }
  const todo = items.filter((it) => !cache.has(k(it.key)));
  const turn = useTurn(), next = thumbsRead() && turn ? todo.slice(0, AHEAD).map((it) => ({ key: k(it.key), spec: shownSpec(it.spec, seedling), passing: it.passing })) : [];
  // Portalled to <body>, outside the zoomed editor UI, so the picture is always SIZE pixels.
  const mounted = useKept(next.length > 0), baker = mounted ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas key="baker" frameloop={busy || !next.length ? "never" : "always"} gl={{ preserveDrawingBuffer: true, alpha: true }} dpr={1} style={{ width: SIZE, height: SIZE }} camera={{ fov: 36 }}>
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        {next.map((it, i) => <Shot key={it.key} spec={it.spec} on={!i} onShot={(url) => { cache.set(it.key, url); if (!it.passing) keepThumb(it.spec, url); bump((v) => v + 1); }} />)}
      </Canvas>
    </div>,
    document.body,
  ) : null;
  return { thumb: (key: string) => cache.get(k(key)), drop: (key: string) => { cache.delete(k(key)); }, baker };
}

/** Pictures of Looks: a ball of each one's real material (owner, 2026-12-13: "material balls will do, no need to render the
 *  plant"). The same pipeline as a flower part; one small canvas for all of them, a few frames each. */
const BALL = ensureAlong(new THREE.SphereGeometry(0.09, 48, 32), "y");
BALL.computeBoundingSphere();
const STILL: PlantMotion = { stemSway: 0, stemGlitch: 0, stemGlitchBlock: 0.4, stemSpeed: 0.5, stemLength: 1, whole: { glitch: 0, glitchBlock: 0.4, speed: 0.5 } };
const buffer = new THREE.Vector2();
function BallShot({ look, onShot }: { look: Recipe; onShot: (url: string) => void }) {
  const gl = useThree((s) => s.gl);
  const n = useRef(0), made = useRef<(() => boolean) | null>(null), done = useRef<(() => boolean) | null>(null), group = useRef<THREE.Group>(null);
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
    made.current ??= makeShaders(state.gl, state.scene, state.camera);
    group.current!.visible = made.current();
    if (!group.current!.visible) return;
    if (++n.current === 5) done.current = cardDone(gl);
    else if (done.current?.()) { done.current = null; onShot(gl.domElement.toDataURL("image/jpeg", 0.92)); }
  });
  return (
    <group ref={group} rotation={[0.35, -0.5, 0]}>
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
  const i = keys.findIndex((k) => !cache.has(k)), turn = useTurn(), mounted = useKept(i >= 0 && turn);
  const baker = mounted ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas frameloop={busy || i < 0 || !turn ? "never" : "always"} gl={{ preserveDrawingBuffer: true }} dpr={1} style={{ width: SIZE, height: SIZE }} camera={{ position: [0, 0, 0.62], fov: 17.2 }}>
        <color attach="background" args={["#c3cde2"]} />
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        {i >= 0 && <BallShot key={keys[i]} look={recipes[i]} onShot={(url) => { cache.set(keys[i], url); bump((v) => v + 1); }} />}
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
        <SmoothChange />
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
