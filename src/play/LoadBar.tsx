// The loading bar (owner, 2026-12-14: "a progress bar, in the look we have"): the sliders' white bar and upright line, and what
// is loaded of it is a window onto the moving haze (owner, the same day: "no background on the loading page; put its animation into the bar's mask").
// `value` (0 – 1) when the place knows it; otherwise it follows what the screen still waits for (hold.ts).
import { useEffect, useRef } from "react";
import { HazeBackdrop } from "./haze";
import { progress, useHold } from "./hold";

export function LoadBar({ value }: { value?: number }) {
  const bar = useRef<HTMLElement>(null), picture = useRef<HTMLDivElement>(null), line = useRef<HTMLSpanElement>(null);
  const done = useHold((s) => s.phase !== "load");
  const own = value === undefined;
  useEffect(() => {
    const show = (real: number, to: number, seconds: number) => {
      const b = bar.current, p = picture.current;
      if (!b || !p) return;
      // moved by transform: that keeps going while the page itself is busy building plants
      // the window slides in from the left, the haze in it slides back as far: so it stands still while more of it shows
      b.style.transition = p.style.transition = `transform ${seconds}s cubic-bezier(0.1, 0.8, 0.25, 1)`;
      b.style.transform = `translateX(calc(${to - 1} * (100% - 3px)))`;
      p.style.transform = `translateX(calc(${1 - to} * (100% - 3px)))`;
      line.current?.setAttribute("aria-valuenow", String(Math.round(real * 100)));
    };
    if (value !== undefined) return show(value, value, 0.3);
    if (done) return show(1, 1, 0.25);
    let frame = 0, was = -1;
    const look = () => {
      const p = progress();
      // after each step it creeps a third of the way on, slower and slower, so it never stands still for long
      if (p > was) { was = p; show(p, p + (1 - p) * 0.35, 5); }
      frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => cancelAnimationFrame(frame);
  }, [value, done]);
  return (
    <div className={own ? "pl-loading" : "pl-loading own"}>
      <span className="pl-load-bar" ref={line} role="progressbar" aria-label="Loading" aria-valuemin={0} aria-valuemax={100}><i ref={bar}><div ref={picture}><HazeBackdrop kind="load" /></div></i></span>
    </div>
  );
}
