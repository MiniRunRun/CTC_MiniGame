// Plant thumbnails for the editor's Classification: each preset is rendered once in a small hidden canvas and kept
// as a picture (data URL) for the visit, so the list costs one WebGL context however long it gets.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PlantView } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";
import { shownSpec, useReveal } from "./reveal";
import type { Recipe } from "../lab/labStore";
import STARTERS from "./starters.json";

const cache = new Map<string, string>(); // key → data URL
const SIZE = 168; // px, 2× the 84 px tile
const FRAMES = 12; // let materials and textures settle before the snapshot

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

/** Looks down into the flower from close by, so its petals fill the picture: the surface is what it is about. */
function closeUp(camera: THREE.Camera, obj: THREE.Object3D) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
  const cam = camera as THREE.PerspectiveCamera;
  const top = new THREE.Vector3(center.x, box.max.y - Math.max(size.x, size.z) * 0.16, center.z);
  const dist = ((Math.max(size.x, size.z) * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * 0.74;
  cam.position.copy(top).addScaledVector(new THREE.Vector3(0.3, 0.8, 0.52).normalize(), dist);
  cam.near = dist / 100; cam.far = dist * 10; cam.updateProjectionMatrix();
  cam.lookAt(top);
}

/** Renders the plant, fits the camera to its bounds, waits for materials to settle, then hands back the picture. */
function Shot({ spec, close, onShot }: { spec: PlantSpec; close: boolean; onShot: (url: string) => void }) {
  const { camera, gl } = useThree();
  const group = useRef<THREE.Group>(null);
  const n = useRef(0);
  useFrame(() => {
    n.current += 1;
    if (n.current === 3 && group.current) close ? closeUp(camera, group.current) : fitCamera(camera, group.current);
    if (n.current === FRAMES) onShot(close ? gl.domElement.toDataURL("image/jpeg", 0.9) : gl.domElement.toDataURL("image/png"));
  });
  return <group ref={group}><PlantView spec={spec} /></group>;
}

/** The key of one of the player's flowers: it changes when the flower is edited, so its picture is made again. */
export const plantKey = (f: { id: string; spec: PlantSpec }) => `${f.id}:${JSON.stringify(f.spec).length}`;

/** Thumbnails for `items` (keyed by `key`), filled in one by one. `close`: pictures of a surface (the Looks tiles),
 *  each a flower seen from close by on its own background, instead of the whole plant on nothing. */
export function usePlantThumbs(items: { key: string; spec: PlantSpec; background?: string }[], close = false) {
  const [, bump] = useState(0);
  // Seedling only (reveal.ts): the pictures show the seedling; a key of their own, so switching keeps both sets
  const seedling = useReveal((s) => s.seedling) && !close;
  const k = (key: string) => (seedling ? key + ":seedling" : key);
  const todo = items.filter((it) => !cache.has(k(it.key)));
  const first = todo[0];
  const next = first && { key: k(first.key), spec: shownSpec(first.spec, seedling), background: first.background ?? "#aeb7c8" };
  // Portalled to <body>, outside the zoomed editor UI, so the picture is always SIZE pixels.
  const baker = next ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas key="baker" gl={{ preserveDrawingBuffer: true, alpha: true }} dpr={1} style={{ width: SIZE, height: SIZE }} camera={{ fov: 36 }}>
        {close && <color attach="background" args={[next.background]} />}
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <Shot key={next.key} spec={next.spec} close={close} onShot={(url) => { cache.set(next.key, url); bump((v) => v + 1); }} />
      </Canvas>
    </div>,
    document.body,
  ) : null;
  return { thumb: (key: string) => cache.get(k(key)), baker };
}

/** The flower every Look is shown on: one wide double bloom, nothing else in the way. */
const MODEL = (STARTERS as { name: string; spec: PlantSpec }[])[0].spec;
function onModel(r: Recipe): PlantSpec {
  const dress = (p: PlantSpec["parts"][keyof PlantSpec["parts"]]) => ({ ...p, color: r.a.color, material: { ...r.a.material, simple: undefined }, mix: r.mix });
  const p = MODEL.parts;
  return {
    ...MODEL,
    architecture: { ...MODEL.architecture, mode: "single" },
    parts: {
      ...p,
      stem: { ...p.stem, shape: { ...p.stem.shape, length: 0.12, lean: 0 } },
      leaves: { ...p.leaves, shape: { ...p.leaves.shape, count: 0 } },
      sepals: { ...p.sepals, shape: { ...p.sepals.shape, budCount: 0 } },
      petals: dress(p.petals), center: dress(p.center),
    } as PlantSpec["parts"],
    growth: { ...MODEL.growth, on: false },
  };
}
/** Pictures of Looks (owner, 2026-12-13: "real pictures of the effect"): each Look worn by the same flower, rendered
 *  with its real material the first time it is needed. */
export function useLookPictures(recipes: Recipe[]) {
  const items = useMemo(() => recipes.map((r) => ({ key: `look:${r.name}:${JSON.stringify([r.a, r.mix])}`, spec: onModel(r), background: r.background })), [recipes]);
  const { thumb, baker } = usePlantThumbs(items, true);
  return { pictures: items.map((it) => thumb(it.key)), baker };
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
