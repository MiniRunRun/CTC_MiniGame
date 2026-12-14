// Put inside a screen's <Canvas>: holds the screen (hold.ts) until its scene is built, its shaders are there and it was
// really drawn. Until the shaders are there nothing is drawn: drawing would make them one by one, with the page stuck
// meanwhile (prepare.ts makes them side by side). The page itself never waits for the graphics card.
// SmoothChange: the same for a view that is already shown and gets new materials.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { held, loadTurn, sceneAt, sceneDone } from "./hold";
import { cardDone, drawInSteps, makeShaders } from "./prepare";

function Gate({ settled, turn, onDone }: { settled?: () => boolean; turn: number; onDone: () => void }) {
  const { gl, scene, camera } = useThree();
  const s = useRef({ n: 0, made: null as null | (() => boolean), drawn: null as null | (() => boolean), whole: null as null | (() => boolean) }).current;
  // a frame callback with a priority takes over the drawing
  useFrame(() => {
    if (!held()) return onDone(); // the time was up
    const draw = () => gl.render(scene, camera);
    if (!s.made) {
      gl.debug.checkShaderErrors = false;
      if (++s.n < 3 || (settled && !settled())) return;
      s.made = makeShaders(gl, scene, camera);
      sceneAt(turn, 0.35);
    } else if (!s.drawn) {
      if (!s.made()) return;
      s.drawn = drawInSteps(gl, scene, draw);
      sceneAt(turn, 0.6);
    } else if (!s.whole) {
      if (!s.drawn()) return;
      sceneAt(turn, 0.85);
      draw(); draw(); // all of it; once more for what the first one only started
      s.whole = cardDone(gl);
    } else if (s.whole()) { draw(); onDone(); }
  }, 1);
  return null;
}
export function SceneReady({ settled }: { settled?: () => boolean }) {
  const [on, setOn] = useState(held);
  const [turn] = useState(loadTurn);
  return on ? <Gate settled={settled} turn={turn} onDone={() => { sceneDone(turn); setOn(false); }} /> : null;
}

const WAIT = 8000; // ms at most
/** New materials (another style, motion or plant) are made before they are drawn; until then the picture before stays, and
 *  the page goes on. Without it the page stood still for each of them. */
export function SmoothChange() {
  const s = useRef({ seen: new WeakMap<THREE.Material, string>(), made: null as null | (() => boolean), drawn: null as null | (() => boolean), t0: 0 }).current;
  const target = useRef<THREE.WebGLRenderTarget | null>(null);
  useEffect(() => () => { target.current?.dispose(); target.current = null; }, []);
  useFrame(({ gl, scene, camera }) => {
    if (held()) return; // SceneReady draws
    let fresh = false;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (!m || Array.isArray(m)) return;
      const key = `${m.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? "" : m.customProgramCacheKey()}${m.transparent}${((m as THREE.MeshPhysicalMaterial).transmission ?? 0) > 0}${(o as THREE.InstancedMesh).isInstancedMesh}`;
      if (s.seen.get(m) !== key) { s.seen.set(m, key); fresh = true; }
    });
    if (fresh) { s.made = makeShaders(gl, scene, camera); s.drawn = null; s.t0 ||= performance.now(); }
    if (s.made && performance.now() - s.t0 < WAIT) {
      if (!s.made()) return;
      // drawn first where nobody sees it, a few at a time; a picture of the same kind as the screen's, or the card makes them twice
      s.drawn ??= drawInSteps(gl, scene, () => {
        if (!target.current) {
          const t = target.current = new THREE.WebGLRenderTarget(64, 64, { samples: 4, stencilBuffer: true });
          t.texture.colorSpace = THREE.SRGBColorSpace;
          t.texture.internalFormat = "RGBA8";
          (t as THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean }).isXRRenderTarget = true;
        }
        gl.setRenderTarget(target.current);
        gl.render(scene, camera);
        gl.setRenderTarget(null);
      });
      if (!s.drawn()) return;
    }
    s.made = s.drawn = null; s.t0 = 0;
    gl.render(scene, camera);
  }, 1);
  return null;
}
