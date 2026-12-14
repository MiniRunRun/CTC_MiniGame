// Every screen loads first and shows itself when it is done (owner, 2026-12-14: "load it completely, then show it with its
// motion, or it feels stuck"). PlayApp changes screens in steps: the old one fades out (leave), the new one is built unseen
// (load: plants, shaders, small pictures, type), then it comes in and its entrance starts (in). Whatever a screen still
// waits for holds it with `waitFor`; LIMIT ends the wait whatever happens.
import { useEffect, useLayoutEffect } from "react";
import { create } from "zustand";

export type Phase = "load" | "in" | "still" | "leave";
export const useHold = create<{ phase: Phase }>(() => ({ phase: "load" }));
/** The screen is being built and nobody sees it. */
export const held = () => useHold.getState().phase === "load";
export const LEAVE = 320, ENTER = 1500, LIMIT = 9000; // ms

// A 3D screen's canvas starts a few frames after the page around it: its SceneReady says when it is done.
let scene = true, turn = 0;
// For the loading bar: how much of the scene is there (0 – 1), and the most small pictures that were waited for at once.
let built = 0, flat = false, most = 0, shown = 0;
/** Builds a screen unseen; `with3d`: its scene has a SceneReady. */
export function startLoading(with3d: boolean) { scene = with3d; flat = !with3d; turn++; built = most = shown = 0; useHold.setState({ phase: "load" }); }
/** Which loading this is: the screen before may still report late. */
export const loadTurn = () => turn;
export const sceneDone = (of: number) => { if (of === turn) { scene = false; built = 1; } };
/** How far the scene is, 0 – 1 (SceneReady). */
export const sceneAt = (of: number, part: number) => { if (of === turn) built = Math.max(built, part); };

const waits = new Map<symbol, number>(); // what is waited for → how many things are still to do there
/** Holds the screen until the function it gives back is called. */
export function waitFor(left = 1): () => void {
  const w = Symbol();
  waits.set(w, left);
  return () => { waits.delete(w); };
}
/** `left`: how many things it waits for, for the loading bar. */
export function useWait(on: boolean, left = 1) {
  useLayoutEffect(() => (on ? waitFor(left) : undefined), [on, left]);
}
/** How much of the screen is loaded, 0 – 1; never goes back. The scene counts as much as eight small pictures. */
export function progress(): number {
  let left = 0;
  for (const n of waits.values()) left += n;
  most = Math.max(most, left);
  const all = (flat ? 0 : 8) + most;
  if (all) shown = Math.max(shown, ((flat ? 0 : 8) * built + most - left) / all);
  return shown;
}

/** While loading: shows the screen once nothing holds it and its pictures and type are there. */
export function useLoading(root: React.RefObject<HTMLElement | null>, at: string) {
  const phase = useHold((s) => s.phase);
  useEffect(() => {
    if (phase !== "load") return;
    const t0 = performance.now();
    let frame = 0, n = 0;
    const look = () => {
      const ready = ++n > 3 && !scene && !waits.size && document.fonts.status === "loaded" && [...(root.current?.querySelectorAll("img") ?? [])].every((i) => i.complete);
      if (ready || performance.now() - t0 > LIMIT) return useHold.setState({ phase: "in" });
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [phase, at, root]);
  useEffect(() => {
    if (phase !== "in") return;
    const t = setTimeout(() => useHold.setState({ phase: "still" }), ENTER);
    return () => clearTimeout(t);
  }, [phase]);
  return phase;
}
