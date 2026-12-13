// The console's tool bubbles coming out (owner, 2026-12-13: "when they appear they should stick together, like
// Construct's animation"): each bubble is born as a small drop at the console's edge, pulls a liquid neck out behind it
// and stays joined to the console by that neck, as the editor's blocks are joined (play.css "One liquid column"); its
// label comes in last. Closing plays it backwards. The resting places and the way back to the edge (--dx / --dy) are in
// play.css. Runs outside React: only while something moves.
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const TIME = 0.55, STEP = 0.09, BACK = 1.6; // seconds a bubble, seconds between two; closing is this much quicker
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };

/** The neck from the edge point a to the bubble at p (radius r): wide at both ends, pinched in the middle. */
function neck(ax: number, ay: number, ux: number, uy: number, px: number, py: number, r: number, pinch: number) {
  const nx = -uy, ny = ux, base = r * 0.86, foot = 8; // foot: how far it reaches in under the console
  const cos = Math.cos(0.76), sin = Math.sin(0.76), k = r * 0.62 * pinch;
  const side = (s: number) => ({
    b: [ax - ux * foot + nx * s * base, ay - uy * foot + ny * s * base],
    c: [ax + nx * s * (base - base * 0.72 * pinch), ay + ny * s * (base - base * 0.72 * pinch)],
    q: [px + r * (-ux * cos + nx * s * sin), py + r * (-uy * cos + ny * s * sin)],
    d: [px + r * (-ux * cos + nx * s * sin) + k * (-ux * sin - nx * s * cos), py + r * (-uy * cos + ny * s * sin) + k * (-uy * sin - ny * s * cos)],
  });
  const f = (v: number[]) => `${v[0].toFixed(2)} ${v[1].toFixed(2)}`;
  const l = side(1), m = side(-1);
  return `M${f(l.b)}C${f(l.c)} ${f(l.d)} ${f(l.q)}L${px.toFixed(2)} ${py.toFixed(2)}L${f(m.q)}C${f(m.d)} ${f(m.c)} ${f(m.b)}Z`;
}

export function Spread({ open, children }: { open: boolean; children: React.ReactNode }) {
  const [there, setThere] = useState(open);
  if (open && !there) setThere(true);
  const tools = useRef<HTMLDivElement>(null), path = useRef<SVGPathElement>(null);
  const clock = useRef(0);

  const draw = () => {
    const box = tools.current;
    if (!box || !path.current) return;
    let d = "";
    [...box.children].forEach((c, i) => {
      const b = c as HTMLElement, cs = getComputedStyle(b);
      const t = (clock.current - i * STEP) / TIME, out = ease(t);
      const size = parseFloat(cs.width), dx = parseFloat(cs.getPropertyValue("--dx")) || 0, dy = parseFloat(cs.getPropertyValue("--dy")) || 0;
      const x = parseFloat(cs.left) + size / 2, y = parseFloat(cs.top) + size / 2, way = Math.hypot(dx, dy) || 1;
      const grown = t <= 0 ? 0 : 0.2 + 0.8 * ease(t / 0.8);
      const moving = t < 1;
      b.style.translate = moving ? `${dx * (1 - out)}px ${dy * (1 - out)}px` : "";
      b.style.scale = moving ? `${grown}` : "";
      b.classList.toggle("bare", t < 0.75); // no label yet
      if (grown) d += neck(x + dx, y + dy, -dx / way, -dy / way, x + dx * (1 - out), y + dy * (1 - out), (size / 2) * grown, out);
    });
    path.current.setAttribute("d", d);
  };

  // React rewrites a button's class when it is picked: put the rest of it back
  useLayoutEffect(draw);

  useEffect(() => {
    const end = TIME + STEP * Math.max(0, (tools.current?.children.length ?? 1) - 1);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) clock.current = open ? end : 0;
    let last = performance.now(), frame = 0;
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      clock.current = Math.min(end, Math.max(0, clock.current + (open ? dt : -dt * BACK)));
      draw();
      if (open ? clock.current < end : clock.current > 0) frame = requestAnimationFrame(step);
      else if (!open) setThere(false);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  if (!there) return null;
  return (
    <>
      <svg className="pl-con-necks" viewBox="0 0 370 400" aria-hidden><path ref={path} /></svg>
      <div className={open ? "pl-con-tools" : "pl-con-tools leaving"} ref={tools} inert={!open}>{children}</div>
    </>
  );
}
