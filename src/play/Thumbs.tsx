// Plant thumbnails for the editor's Classification: each preset is rendered once in a small hidden canvas and kept
// as a picture (data URL) for the visit, so the list costs one WebGL context however long it gets.
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { PlantView } from "../scene/Plant";
import { SceneLights } from "../scene/SceneLights";
import { LIGHT_DARK_DEFAULT, LIGHT_WARM_DEFAULT, type PlantSpec } from "../plant/spec";

const cache = new Map<string, string>(); // key → data URL
const SIZE = 168; // px, 2× the 84 px tile
const FRAMES = 12; // let materials and textures settle before the snapshot

/** Renders the plant, fits the camera to its bounds (3/4 view from slightly above), waits for materials to settle,
 *  then hands back the picture. */
function Shot({ spec, onShot }: { spec: PlantSpec; onShot: (url: string) => void }) {
  const { camera, gl } = useThree();
  const group = useRef<THREE.Group>(null);
  const n = useRef(0);
  useFrame(() => {
    n.current += 1;
    if (n.current === 3 && group.current) {
      const box = new THREE.Box3().setFromObject(group.current);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const cam = camera as THREE.PerspectiveCamera;
      const r = Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5 || 0.5;
      const dist = (r / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * 1.1;
      const dir = new THREE.Vector3(0.45, 0.3, 0.84).normalize();
      cam.position.copy(center).addScaledVector(dir, dist);
      cam.near = dist / 100; cam.far = dist * 10; cam.updateProjectionMatrix();
      cam.lookAt(center);
    }
    if (n.current === FRAMES) onShot(gl.domElement.toDataURL("image/png"));
  });
  return <group ref={group}><PlantView spec={spec} /></group>;
}

/** Thumbnails for `items` (keyed by `key`), filled in one by one. */
export function usePlantThumbs(items: { key: string; spec: PlantSpec }[]) {
  const [, bump] = useState(0);
  const todo = items.filter((it) => !cache.has(it.key));
  const next = todo[0];
  // Portalled to <body>, outside the zoomed editor UI, so the picture is always SIZE pixels.
  const baker = next ? createPortal(
    <div className="ed-thumb-baker" aria-hidden>
      <Canvas key="baker" gl={{ preserveDrawingBuffer: true, alpha: true }} dpr={1} style={{ width: SIZE, height: SIZE }} camera={{ fov: 36 }}>
        <SceneLights white cinema={false} dark={LIGHT_DARK_DEFAULT} warm={LIGHT_WARM_DEFAULT} />
        <Shot key={next.key} spec={next.spec} onShot={(url) => { cache.set(next.key, url); bump((v) => v + 1); }} />
      </Canvas>
    </div>,
    document.body,
  ) : null;
  return { thumb: (key: string) => cache.get(key), baker };
}
