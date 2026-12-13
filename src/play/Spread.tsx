// Bubbles that come out and stay joined, like Construct's blocks (play.css "One liquid column"; owner, 2026-12-13): each
// is born as a small drop, pulls a liquid neck out behind it and stays joined by it; its label or picture comes in last.
// Closing plays it backwards.
//   Spread   the console's tools: every bubble on its own neck from the console's edge. Places and the way back to the
//            edge (--dx / --dy) are in play.css.
//   Chain    Your plants: one row of bubbles out of the orb, each one out of the one before; it scrolls sideways. Places
//            are computed here.
// Runs outside React: only while something moves.
import { Children, useEffect, useLayoutEffect, useRef, useState } from "react";

const TIME = 0.55, BACK = 1.6; // seconds a bubble takes; closing is this much quicker
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };
const f = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** The neck from the edge point a to the bubble at p (radius r): wide at both ends, pinched in the middle. */
function neck(ax: number, ay: number, ux: number, uy: number, px: number, py: number, r: number, pinch: number) {
  const nx = -uy, ny = ux, base = r * 0.86, foot = 8; // foot: how far it reaches in under the console
  const cos = Math.cos(0.76), sin = Math.sin(0.76), k = r * 0.62 * pinch, in_ = base - base * 0.72 * pinch;
  const side = (s: number) => {
    const qx = px + r * (-ux * cos + nx * s * sin), qy = py + r * (-uy * cos + ny * s * sin);
    return { b: f(ax - ux * foot + nx * s * base, ay - uy * foot + ny * s * base), c: f(ax + nx * s * in_, ay + ny * s * in_), q: f(qx, qy), d: f(qx + k * (-ux * sin - nx * s * cos), qy + k * (-uy * sin - ny * s * cos)) };
  };
  const l = side(1), m = side(-1);
  return `M${l.b}C${l.c} ${l.d} ${l.q}L${f(px, py)}L${m.q}C${m.d} ${m.c} ${m.b}Z`;
}
/** The neck between two bubbles. */
function bridge(ax: number, ay: number, ra: number, bx: number, by: number, rb: number) {
  const d = Math.hypot(bx - ax, by - ay);
  if (d < 1) return "";
  const ux = (bx - ax) / d, uy = (by - ay) / d, nx = -uy, ny = ux, cos = Math.cos(0.7), sin = Math.sin(0.7);
  const k = Math.max(0, d - (ra + rb) * cos) * 0.42;
  const side = (s: number) => {
    const px = ax + ra * (ux * cos + nx * s * sin), py = ay + ra * (uy * cos + ny * s * sin);
    const qx = bx + rb * (-ux * cos + nx * s * sin), qy = by + rb * (-uy * cos + ny * s * sin);
    return { p: f(px, py), c: f(px + k * (ux * sin - nx * s * cos), py + k * (uy * sin - ny * s * cos)), d: f(qx + k * (-ux * sin - nx * s * cos), qy + k * (-uy * sin - ny * s * cos)), q: f(qx, qy) };
  };
  const l = side(1), m = side(-1);
  return `M${f(ax, ay)}L${l.p}C${l.c} ${l.d} ${l.q}L${f(bx, by)}L${m.q}C${m.d} ${m.c} ${m.p}Z`;
}

/** The clock both run on: up to the end while open, back to 0 when closed. `there`: something is (still) to be shown. */
function useBubbles(open: boolean, step: number, draw: (clock: number, box: HTMLElement) => void) {
  const [there, setThere] = useState(open);
  if (open && !there) setThere(true);
  const box = useRef<HTMLDivElement>(null), clock = useRef(0);
  const paint = () => { if (box.current) draw(clock.current, box.current); };
  const latest = useRef(paint);
  latest.current = paint;
  useLayoutEffect(paint); // React rewrites a button's class when it is picked: put the rest of it back
  useEffect(() => {
    const end = () => TIME + step * Math.min(12, box.current?.children.length ?? 0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) clock.current = open ? end() : 0;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      clock.current = Math.min(end(), Math.max(0, clock.current + (open ? dt : -dt * BACK)));
      latest.current();
      if (open ? clock.current < end() : clock.current > 0) frame = requestAnimationFrame(tick);
      else if (!open) setThere(false);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, step]);
  return { there, box };
}
/** Puts a bubble on its way: `x`, `y` off its resting place, `grown` 0 – 1 of its size. */
function place(b: HTMLElement, t: number, x: number, y: number, grown: number) {
  b.style.translate = t < 1 ? `${x}px ${y}px` : "";
  b.style.scale = t < 1 ? `${grown}` : "";
  b.classList.toggle("bare", t < 0.75); // no label yet
}
const grownAt = (t: number) => (t <= 0 ? 0 : 0.2 + 0.8 * ease(t / 0.8));

const STEP = 0.09;
export function Spread({ open, children }: { open: boolean; children: React.ReactNode }) {
  const path = useRef<SVGPathElement>(null);
  const { there, box } = useBubbles(open, STEP, (clock, el) => {
    let d = "";
    [...el.children].forEach((c, i) => {
      const b = c as HTMLElement, cs = getComputedStyle(b);
      const t = (clock - i * STEP) / TIME, out = ease(t), grown = grownAt(t);
      const size = parseFloat(cs.width), dx = parseFloat(cs.getPropertyValue("--dx")) || 0, dy = parseFloat(cs.getPropertyValue("--dy")) || 0;
      const x = parseFloat(cs.left) + size / 2, y = parseFloat(cs.top) + size / 2, way = Math.hypot(dx, dy) || 1;
      place(b, t, dx * (1 - out), dy * (1 - out), grown);
      if (grown) d += neck(x + dx, y + dy, -dx / way, -dy / way, x + dx * (1 - out), y + dy * (1 - out), (size / 2) * grown, out);
    });
    path.current?.setAttribute("d", d);
  });
  if (!there) return null;
  return (
    <>
      <svg className="pl-con-necks" viewBox="0 0 370 400" aria-hidden><path ref={path} /></svg>
      <div className="pl-con-tools" ref={box} inert={!open}>{children}</div>
    </>
  );
}

/** Your plants' bubbles: radius, distance between two, and the orb they come from (px on the console). */
const R = 33, PITCH = 78, ORB = { x: 50, y: 354, r: 44 }, CHAIN_STEP = 0.05;
const ROW = ORB.y + ORB.r + 13 + R; // the middle line of the row
const PADY = 14; // room in the scrolling box for what sticks out of a bubble
/** One row (owner, 2026-12-13: "in one line, the player can scroll"): `first` stays under the orb; the others are strung
 *  to its right in a box `width` px wide that scrolls sideways, sliding in under `first`, always joined to it. */
export function Chain({ open, width, first, children }: { open: boolean; width: number; first: React.ReactNode; children: React.ReactNode }) {
  const stalk = useRef<SVGPathElement>(null), path = useRef<SVGPathElement>(null), head = useRef<HTMLDivElement>(null), scroll = useRef<HTMLDivElement>(null);
  const at = useRef(0);
  const draw = (clock: number, el: HTMLElement) => {
    at.current = clock;
    const h = head.current, sc = scroll.current;
    if (!h || !sc) return;
    const t0 = clock / TIME, y0 = ORB.y + (ROW - ORB.y) * ease(t0), g0 = grownAt(t0);
    place(h, t0, 0, y0 - ROW, g0);
    stalk.current?.setAttribute("d", g0 ? bridge(ORB.x, ORB.y, ORB.r, ORB.x, y0, R * g0) : "");
    // in the box: x = 0 is the middle of `first`, wherever it is scrolled to
    const left = sc.scrollLeft, from = Math.floor(left / PITCH);
    const lift = y0 - ROW, mid = PADY + R;
    let d = "", px = left, pr = R * g0;
    [...el.children].forEach((c, i) => {
      const b = c as HTMLElement, x1 = (i + 1) * PITCH, k = i - from; // k: its turn, counted from the first one in sight
      const t = k < 0 ? 1 : (clock - Math.min(k + 1, 12) * CHAIN_STEP) / TIME, grown = grownAt(t);
      const x = x1 <= left ? x1 : px + (x1 - px) * ease(t);
      b.style.left = `${x1 - R}px`;
      place(b, t, x - x1, lift, grown);
      if (x1 <= left) return; // already under `first`
      if (grown) d += bridge(px, mid + lift, pr, x, mid + lift, R * grown);
      px = x; pr = R * grown;
    });
    path.current?.setAttribute("d", d);
    sc.classList.toggle("fades", left + sc.clientWidth < sc.scrollWidth - 4);
  };
  const { there, box } = useBubbles(open, CHAIN_STEP, draw);
  if (!there) return null;
  const n = Children.count(children), total = n * PITCH + R + 6;
  return (
    <>
      <svg className="pl-con-necks" viewBox="0 0 370 400" aria-hidden><path ref={stalk} /></svg>
      <div className="pl-chain" inert={!open}>
        <div className="pl-chain-scroll" ref={scroll} style={{ left: ORB.x, top: ROW - R - PADY, width: Math.min(width, total), height: (R + PADY) * 2 }}
          onScroll={() => { if (box.current) draw(at.current, box.current); }}
          onWheel={(e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
          <svg className="pl-con-necks" style={{ width: total, height: (R + PADY) * 2 }} aria-hidden><path ref={path} /></svg>
          <div className="pl-chain-row" ref={box} style={{ width: total, top: PADY }}>{children}</div>
        </div>
        <div className="pl-chain-head" ref={head} style={{ left: ORB.x - R, top: ROW - R }}>{first}</div>
      </div>
    </>
  );
}
