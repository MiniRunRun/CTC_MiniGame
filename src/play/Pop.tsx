// What a button at the foot of Construct opens (the question before deleting, the pictures of New flower). It unfolds like a
// section of the editor's Plant Form column (Sec in Construct.tsx; owner, 2026-12-14: "its animation like the Plant Form panel"),
// only upward: the white comes out of the button's bubble as wide as that, gets taller and then wider, and what is in it
// goes from blurred to sharp. One timeline, very slow at both ends; closing plays it backwards, from wherever it is.
// Open, it hangs on its bubble by the garden's thin neck (PullMenu.tsx, gum).
// `down`: the same from the menu top right (the editor's question before leaving; owner, 2026-12-14: "it must not float"). There
// it lies over the columns, so it draws its white itself, with its own glow; the white round the ☰ gets wide enough to hold the neck.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FOLD } from "./Construct";
import { reframe } from "./PanelFrame";
import { bubble, gum } from "./PullMenu";

const AIR = 9, ROUND = 17, DEEP = 3, SOFT = 90; // px: from its bubble; corners; how far inside that it starts; the soft far end
const part = (v: number) => Math.min(1, Math.max(0, v)), smooth = (v: number) => { const t = part(v); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** FOLD.easing, cubic-bezier(0.55, 0, 0.45, 1), as a number. */
const ease = (x: number) => {
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; if (3 * 0.55 * t * (1 - t) ** 2 + 3 * 0.45 * t * t * (1 - t) + t ** 3 < x) lo = t; else hi = t; }
  return lo * lo * (3 - 2 * lo);
};

const WAIT = 450; // ms: the menu's entries draw back first
const HOLD = 100, IN = 50; // px: how wide the white round the ☰ gets; the neck, from its right end
/** `of`: the `data-name` of the bubble it belongs to; or `down`, beside a PullMenu. */
export function Pop({ open, of, down = false, wide = false, children }: { open: boolean; of?: string; down?: boolean; wide?: boolean; children: ReactNode }) {
  const [shown, setShown] = useState(open), [frame, setFrame] = useState<SVGSVGElement | null>(null);
  const box = useRef<HTMLDivElement>(null), svg = useRef<SVGSVGElement>(null), white = useRef<SVGPathElement>(null), clock = useRef(0), last = useRef<ReactNode>(null);
  if (open) last.current = children; // while it closes it still shows what it showed
  if (open && !shown) setShown(true);
  useEffect(() => { if (!down) setFrame(document.querySelector<SVGSVGElement>(".pl-screen > .pl-frame")); }, [down]);
  useLayoutEffect(() => {
    const el = box.current, path = white.current, on = down ? svg.current : frame;
    const group = down ? el?.parentElement?.querySelector<HTMLElement>(".pl-pull-base") : document.querySelector<HTMLElement>(`.pl-blob[data-name="${of}"]`);
    if (!shown || !el || !path || !on || !group) return;
    const inner = el.firstElementChild as HTMLElement;
    const drawDown = () => {
      const e = ease(clock.current), full = el.offsetHeight, tall = full * e, out = smooth((tall - 14) / Math.max(1, full - 14)), gone = smooth(tall / 70);
      const was = group.style.minWidth;
      group.style.minWidth = e ? `${Math.round(HOLD * smooth(tall / 40))}px` : "";
      if (group.style.minWidth !== was) reframe();
      const o = on.getBoundingClientRect(), p = el.getBoundingClientRect(), g = group.getBoundingClientRect(), mid = g.right - IN;
      const left = mix(mid - 10, p.left, out), right = mix(mid + 10, p.right, out), top = mix(g.bottom - DEEP, p.top, gone);
      let d = tall > 0 ? bubble(left - o.left, top - o.top, right - left, tall) : "";
      if (top > g.bottom + 0.5) d += gum(g.bottom - o.top, top - o.top, mid - o.left);
      path.setAttribute("d", d);
      on.style.clipPath = `inset(${g.bottom - o.top - 1}px -900px -900px -900px)`; // no shade on the frame
      const there = e >= 1;
      el.style.clipPath = there ? "" : `inset(${Math.max(0, top - p.top)}px ${p.right - right}px ${Math.max(0, p.bottom - top - tall)}px ${left - p.left}px round ${ROUND}px)`;
      inner.style.opacity = there ? "" : `${part((e - 0.5) / 0.47)}`;
      inner.style.filter = there ? "" : `blur(${(10 * (1 - e)).toFixed(2)}px)`;
      inner.style.maskImage = there ? "" : `linear-gradient(to bottom, #000 ${Math.max(0, tall - SOFT * part((1 - e) / 0.2))}px, transparent ${tall + 1}px)`;
    };
    const drawUp = () => {
      const o = on.getBoundingClientRect(), p = el.getBoundingClientRect(), g = group.getBoundingClientRect(), e = ease(clock.current);
      const tall = p.height * e, out = smooth((tall - 14) / Math.max(1, p.height - 14)), gone = smooth(tall / 70);
      const left = mix(g.left + ROUND, p.left, out), right = mix(g.right - ROUND, p.right, out), low = mix(g.top + DEEP, g.top - AIR, gone), top = low - tall;
      let d = "";
      if (tall > 0) d = bubble(left - o.left, top - o.top, right - left, tall);
      // where it leaves the bubble it is as wide as that, and thins out to the garden's neck
      if (low < g.top - 0.5) d += gum(low - o.top, g.top - o.top, g.left + g.width / 2 - o.left, mix(g.width / 2 - ROUND - 14, 8, smooth((g.top - low) / AIR)));
      path.setAttribute("d", d);
      const there = e >= 1;
      el.style.clipPath = there ? "" : `inset(${top - p.top}px ${p.right - right}px ${Math.max(0, p.bottom - low)}px ${left - p.left}px round ${ROUND}px)`;
      inner.style.opacity = there ? "" : `${part((e - 0.5) / 0.47)}`;
      inner.style.filter = there ? "" : `blur(${(10 * (1 - e)).toFixed(2)}px)`;
      inner.style.maskImage = there ? "" : `linear-gradient(to top, #000 ${Math.max(0, tall - SOFT * part((1 - e) / 0.2))}px, transparent ${tall + 1}px)`;
    };
    const draw = down ? drawDown : drawUp;
    const see = new ResizeObserver(draw);
    for (const x of [el, group, on]) see.observe(x);
    const to = open ? 1 : 0, done = () => { if (!open) setShown(false); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) clock.current = to;
    draw();
    let next = 0, before = 0, wait = down && open && !clock.current ? WAIT : 0;
    const turn = (now: number) => {
      const dt = before ? Math.min(100, now - before) : 0;
      before = now;
      if (wait > 0) { wait -= dt; next = requestAnimationFrame(turn); return; }
      clock.current = open ? Math.min(1, clock.current + dt / FOLD.open) : Math.max(0, clock.current - dt / FOLD.close);
      draw();
      if (clock.current !== to) next = requestAnimationFrame(turn); else done();
    };
    if (clock.current !== to) next = requestAnimationFrame(turn); else done();
    return () => { cancelAnimationFrame(next); see.disconnect(); };
  }, [open, shown, of, down, frame]);
  if (!shown) return null;
  if (down) return <>
    <svg ref={svg} className="pl-pop-white" width={1} height={1} aria-hidden><path ref={white} /></svg>
    <div ref={box} className="pl-pop down" inert={!open}>{last.current}</div>
  </>;
  return <>
    <div ref={box} className={wide ? "pl-pop wide" : "pl-pop"} inert={!open}>{last.current}</div>
    {frame && createPortal(<path ref={white} className="pl-one-blobs" />, frame)}
  </>;
}
