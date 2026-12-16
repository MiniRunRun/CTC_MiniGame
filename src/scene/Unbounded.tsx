// The view can be zoomed out without end (owner, 2026-12-15: "the view must zoom out without limit"): OrbitControls
// gets maxDistance Infinity, and this keeps the camera's far plane past whatever it looks at from however far away,
// with the near plane moving out with it (so depth stays sharp: about 1 : 4000 between the two).
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";

export function Unbounded() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, controls = useThree((s) => s.controls) as unknown as { target?: THREE.Vector3 } | null;
  useFrame(() => {
    const d = controls?.target ? camera.position.distanceTo(controls.target) : camera.position.length();
    const near = Math.max(0.1, d * 0.001), far = Math.max(1000, d * 4);
    if (Math.abs(camera.near - near) > near * 0.05 || Math.abs(camera.far - far) > far * 0.05) {
      camera.near = near; camera.far = far; camera.updateProjectionMatrix();
    }
  });
  return null;
}
