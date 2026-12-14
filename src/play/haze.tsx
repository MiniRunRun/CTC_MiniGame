// Silver haze (owner, 2026-12-13, from three exhibition posters): the background of the player site in the Haze look.
// Blown-out white light with out-of-focus slate shadows in it, a faint ice-blue edge where the two meet, film grain on
// top (haze.css). Drawn on the CPU into a small picture and stretched over the view, so it costs one texture; it is
// the 3D scene's own background (not a see-through canvas), because glass materials need something behind them.
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { FPS, SCENES, paint, type HazeKind } from "./hazePaint";
import { useLook } from "./look";

function hazeCanvas(kind: HazeKind, w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d")!, img = ctx.createImageData(w, h);
  return { canvas, draw: (t: number) => { paint(img, SCENES[kind], t); ctx.putImageData(img, 0, 0); } };
}
/** The haze, drifting slowly (owner, 2026-12-13: on every screen, like on the title). One small canvas and its texture,
 *  repainted while `on`; all screens share one clock, so it doesn't jump from one to the next. */
export function useHaze(kind: HazeKind, on = true) {
  const pic = useMemo(() => {
    const c = hazeCanvas(kind, 176, 110);
    const tex = new THREE.CanvasTexture(c.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    c.draw(performance.now() / 1000);
    return { ...c, tex };
  }, [kind]);
  useEffect(() => () => pic.tex.dispose(), [pic]);
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, last = -1;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const n = Math.floor((now / 1000) * FPS);
      if (n === last) return;
      last = n;
      pic.draw(now / 1000);
      pic.tex.needsUpdate = true;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [pic, on]);
  return pic;
}

/** The page behind a player scene: silver haze in the Haze look, white in the others. `always`: haze in every look. */
export function PageBackground({ kind, always = false }: { kind: HazeKind; always?: boolean }) {
  const haze = useLook() === "haze" || always;
  const scene = useThree((s) => s.scene);
  const { tex } = useHaze(kind, haze);
  useEffect(() => {
    scene.background = haze ? tex : new THREE.Color("#ffffff");
    return () => { scene.background = null; };
  }, [scene, haze, tex]);
  return null;
}

// Behind a page without a 3D scene, under the title, and in the loading bar: painted by a worker straight onto its canvas,
// so it keeps moving while the page itself is busy building plants and shaders.
let worker: Worker | null = null, named = 0;
/** The haze as a plain picture, behind everything in its box. */
export function HazeBackdrop({ kind }: { kind: HazeKind }) {
  const at = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = document.createElement("canvas"), id = ++named;
    canvas.width = 176; canvas.height = 110;
    at.current?.replaceChildren(canvas);
    worker ??= new Worker(new URL("./haze.worker.ts", import.meta.url), { type: "module" });
    const off = canvas.transferControlToOffscreen();
    worker.postMessage({ id, kind, canvas: off, start: performance.timeOrigin, still: matchMedia("(prefers-reduced-motion: reduce)").matches }, [off]);
    return () => worker?.postMessage({ id });
  }, [kind]);
  return <div className="pl-backdrop" ref={at} aria-hidden />;
}
