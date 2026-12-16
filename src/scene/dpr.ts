import { useEffect, useState } from "react";

/** Pixel budget for a 3D canvas (owner, 2026-12-16: full-screen in Safari / Chrome lags, the smaller Claude pane does not).
 *  At 2× on a big window a canvas draws 4–6× the pixels of the pane, so the sharpness is lowered until the window's area
 *  in device pixels stays under BUDGET. The window is an upper bound on the canvas. Phones and small windows keep `max`. */
const BUDGET = 2.2e6; // device px: about the Claude pane at 2×
export function dprCap(max: number) {
  const area = Math.max(1, window.innerWidth * window.innerHeight);
  return Math.max(1, Math.min(max, Math.sqrt(BUDGET / area)));
}
/** `dpr` for an R3F Canvas, following the window size. */
export function useDpr(max = 2): [number, number] {
  const [cap, setCap] = useState(() => dprCap(max));
  useEffect(() => {
    const on = () => setCap(dprCap(max));
    on();
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, [max]);
  return [1, cap];
}
