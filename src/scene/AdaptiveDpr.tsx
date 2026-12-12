// Adaptive pixel ratio (perf audit 2026-12-12): the canvas draws at its full pixel ratio while frames are quick, and
// steps it down (never below 1) while they are slow, then back up once there is room. No UI; the picture only
// softens a little on a busy garden on a high-density screen. Hidden pages (throttled frames) are left alone.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { PERF } from "./perfFlags";

const SLOW_MS = 22; // above this on average: step down
const QUICK_MS = 13; // below this on average: step up
const STEP = 0.25;
const WINDOW = 45; // frames per decision

export function AdaptiveDpr({ max }: { max: number }) {
  const setDpr = useThree((s) => s.setDpr);
  const top = Math.min(max, window.devicePixelRatio || 1);
  const st = useRef({ dpr: top, sum: 0, n: 0, last: 0 });
  useEffect(() => { st.current.dpr = top; setDpr(top); }, [top, setDpr]);
  useFrame(() => {
    const s = st.current, now = performance.now(), dt = now - s.last;
    s.last = now;
    if (!PERF.adaptiveDpr || document.hidden || dt <= 0 || dt > 200) return; // a pause, not a slow frame
    s.sum += dt;
    if (++s.n < WINDOW) return;
    const avg = s.sum / s.n;
    s.sum = 0;
    s.n = 0;
    let d = s.dpr;
    if (avg > SLOW_MS) d = Math.max(1, d - STEP);
    else if (avg < QUICK_MS) d = Math.min(top, d + STEP);
    if (d !== s.dpr) { s.dpr = d; setDpr(d); }
  });
  return null;
}
