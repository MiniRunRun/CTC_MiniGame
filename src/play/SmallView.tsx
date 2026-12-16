// The garden on an upright phone (2026-12-15): the camera stands farther back and higher, so the bed fits the narrow screen, and
// the picture is moved up by what the panels cover at the foot.
import { useEffect, useLayoutEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useSmall } from "./small";

const FAR = 19, FARTHEST = 26, UP = 0.12; // m; m; share of the page's height
/** How far the garden is looked at from: Top / Front / Side (AxisTile.tsx). */
export const gardenFar = () => { const s = useSmall.getState(); return s.small && s.tall ? FAR : 10; };

export function SmallView({ walking }: { walking: boolean }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera, controls = useThree((s) => s.controls) as unknown as { maxDistance: number; target: THREE.Vector3; update: () => void } | null, size = useThree((s) => s.size);
  const on = useSmall((s) => s.small && s.tall), panels = useSmall((s) => s.panels);
  useLayoutEffect(() => {
    if (!on || !controls) return;
    const was = controls.maxDistance;
    controls.maxDistance = Math.max(was, FARTHEST); // the garden has no end to it now (scene/Unbounded.tsx)
    camera.position.set(0, 0.8, 0.75).setLength(FAR).add(controls.target);
    controls.update();
    return () => { controls.maxDistance = was; };
  }, [on, controls, camera]);
  useEffect(() => {
    if (!on || walking || !panels) return;
    camera.setViewOffset(size.width, size.height, 0, size.height * UP, size.width, size.height);
    return () => camera.clearViewOffset();
  }, [on, walking, panels, camera, size]);
  return null;
}
