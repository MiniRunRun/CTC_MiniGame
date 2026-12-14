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
/** Builds a screen unseen; `with3d`: its scene has a SceneReady. */
export function startLoading(with3d: boolean) { scene = with3d; turn++; useHold.setState({ phase: "load" }); }
/** Which loading this is: the screen before may still report late. */
export const loadTurn = () => turn;
export const sceneDone = (of: number) => { if (of === turn) scene = false; };

const waits = new Set<symbol>();
/** Holds the screen until the function it gives back is called. */
export function waitFor(): () => void {
  const w = Symbol();
  waits.add(w);
  return () => { waits.delete(w); };
}
export function useWait(on: boolean) {
  useLayoutEffect(() => (on ? waitFor() : undefined), [on]);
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
