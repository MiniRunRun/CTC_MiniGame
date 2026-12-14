// Put inside a screen's <Canvas>: holds the screen (hold.ts) until its scene is built, its shaders are compiled and
// three pictures were really drawn. Until the shaders are there nothing is drawn: drawing would compile them one by one, with the
// page stuck meanwhile, while compileAsync has the driver do them side by side.
import { useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { held, loadTurn, sceneAt, sceneDone } from "./hold";

const POINT = new Uint8Array(4);
function Gate({ settled, turn, onDone }: { settled?: () => boolean; turn: number; onDone: () => void }) {
  const { gl, scene, camera } = useThree();
  const s = useRef({ step: "build" as "build" | "compile" | "draw", n: 0 }).current;
  // a frame callback with a priority takes over the drawing
  useFrame(() => {
    if (!held()) return onDone(); // the time was up
    if (s.step === "build") {
      gl.debug.checkShaderErrors = false; // asking the driver for its error text makes the page wait for each shader
      if (++s.n < 3 || (settled && !settled())) return;
      s.step = "compile";
      sceneAt(turn, 0.35);
      void gl.compileAsync(scene, camera).catch(() => {}).then(() => { s.step = "draw"; s.n = 0; sceneAt(turn, 0.7); });
    } else if (s.step === "draw") {
      gl.render(scene, camera);
      // reading a point waits until the graphics card is really done with the picture, not only given the work
      const ctx = gl.getContext();
      ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, POINT);
      sceneAt(turn, 0.7 + 0.1 * (s.n + 1));
      if (++s.n >= 3) onDone();
    }
  }, 1);
  return null;
}
export function SceneReady({ settled }: { settled?: () => boolean }) {
  const [on, setOn] = useState(held);
  const [turn] = useState(loadTurn);
  return on ? <Gate settled={settled} turn={turn} onDone={() => { sceneDone(turn); setOn(false); }} /> : null;
}
