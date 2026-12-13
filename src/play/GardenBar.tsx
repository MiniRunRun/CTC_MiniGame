// The garden's tools in Haze (owner, 2026-12-13): one bar at the foot of the screen, CARE · PLANT · BUILD, its three
// pieces joined by small necks. The open one's tools come out of its upper edge as the round bubbles of the free-form
// console before it (owner: "take over how the bubbles came out there"): each is born as a small drop, pulls a liquid neck
// out behind it and stays joined by it; its label comes in last. Closing plays it backwards. The open piece gets as wide as
// its bubbles need. All of it runs on one clock per piece, outside React: only while something moves.
import { useEffect, useLayoutEffect, useRef } from "react";
import { reframe } from "./GardenFrame";

export interface BarTool { id: string; label: string; hint: string }
export interface BarGroup { id: string; title: string; tools: BarTool[] }

/** Sizes in px; x = 0 is the middle of the bar, y = 0 its upper edge. */
const H = 48, GAP = 26, SHUT = 118, R = 29, PITCH = 61, OUT = 15 + R; // OUT: a bubble stands 15 px off the edge
const TIME = 0.55, BACK = 1.6, STEP = 0.09; // seconds a bubble takes; closing is this much quicker; one after the other
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };
const grownAt = (t: number) => (t <= 0 ? 0 : 0.2 + 0.8 * ease(t / 0.8));
const f = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** The neck from the edge at x straight up to a bubble at (x, y) of radius r: wide at both ends, pinched in the middle. */
function neck(x: number, y: number, r: number, pinch: number) {
  const base = r * 0.86, foot = 8; // foot: how far it reaches in under the bar
  const cos = Math.cos(0.76), sin = Math.sin(0.76), k = r * 0.62 * pinch, in_ = base - base * 0.72 * pinch;
  const side = (s: number) => {
    const qx = x + s * r * sin, qy = y + r * cos;
    return { b: f(x + s * base, foot), c: f(x + s * in_, 0), q: f(qx, qy), d: f(qx - s * k * cos, qy + k * sin) };
  };
  const l = side(-1), m = side(1);
  return `M${l.b}C${l.c} ${l.d} ${l.q}L${f(x, y)}L${m.q}C${m.d} ${m.c} ${m.b}Z`;
}
/** Between two pieces of the bar, from x = a on. */
const link = (a: number) => {
  const b = a + GAP, m = H / 2, s = 6, c = 9;
  return `M${a - 1} ${m - s - c}Q${a} ${m - s} ${a + c} ${m - s}H${b - c}Q${b} ${m - s} ${b + 1} ${m - s - c}V${m + s + c}Q${b} ${m + s} ${b - c} ${m + s}H${a + c}Q${a} ${m + s} ${a - 1} ${m + s + c}Z`;
};

export function GardenBar({ groups, open, onOpen, active, onTool }: {
  groups: BarGroup[]; open: string | null; onOpen: (id: string | null) => void; active: string | null; onTool: (id: string) => void;
}) {
  const path = useRef<SVGPathElement>(null), names = useRef<(HTMLButtonElement | null)[]>([]), boxes = useRef<(HTMLDivElement | null)[]>([]);
  const span = useRef<HTMLElement>(null); // how wide the bar is now, for the frame it is part of
  const clocks = useRef(groups.map(() => 0));
  const end = (i: number) => TIME + STEP * groups[i].tools.length;
  const paint = () => {
    const wide = groups.map((g, i) => SHUT + (Math.max(SHUT, g.tools.length * PITCH) - SHUT) * ease(clocks.current[i] / TIME));
    const all = wide.reduce((a, b) => a + b) + GAP * (groups.length - 1);
    let x = -all / 2, d = "";
    if (span.current) { span.current.style.left = `${x}px`; span.current.style.width = `${all}px`; }
    groups.forEach((g, i) => {
      const name = names.current[i], box = boxes.current[i], clock = clocks.current[i];
      if (name) { name.style.translate = `${x}px 0`; name.style.width = `${wide[i]}px`; }
      if (i < groups.length - 1) d += link(x + wide[i]);
      if (box) {
        box.style.visibility = clock > 0 ? "" : "hidden";
        [...box.children].forEach((c, k) => {
          const b = c as HTMLElement, t = (clock - k * STEP) / TIME, out = ease(t), grown = grownAt(t);
          const cx = x + wide[i] / 2 + (k - (g.tools.length - 1) / 2) * PITCH, cy = -OUT * out;
          b.style.translate = `${cx - R}px ${cy - R}px`;
          b.style.scale = `${grown}`;
          b.classList.toggle("bare", t < 0.75); // no label yet
          const r = R * grown; // the bubble is drawn with its neck: one outline
          if (grown) d += neck(cx, cy, r, out) + `M${f(cx - r, cy)}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
        });
      }
      x += wide[i] + GAP;
    });
    path.current?.setAttribute("d", d);
    reframe();
  };
  const latest = useRef(paint);
  latest.current = paint;
  useLayoutEffect(paint); // React rewrites a button's class when it is picked: put the rest of it back
  const at = groups.findIndex((g) => g.id === open);
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      const dt = still ? 9 : Math.min(0.1, (now - last) / 1000);
      last = now;
      let moving = false;
      clocks.current = clocks.current.map((c, i) => {
        const to = i === at ? end(i) : 0;
        if (c === to) return c;
        moving = true;
        return i === at ? Math.min(to, c + dt) : Math.max(0, Math.min(end(i), c) - dt * BACK);
      });
      latest.current();
      if (moving) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <nav className="pl-bar" style={{ height: H }} aria-label="Tools">
      <i className="pl-bar-span" ref={span} />
      <svg className="pl-bar-necks" width={1} height={H} aria-hidden><path ref={path} /></svg>
      {groups.map((g, i) => (
        <div key={g.id} className="pl-con-tools" ref={(el) => { boxes.current[i] = el; }} inert={open !== g.id}>
          {g.tools.map((t) => (
            <button key={t.id} type="button" className={active === t.id ? "on" : ""} aria-pressed={active === t.id} title={t.hint} onClick={() => onTool(t.id)}>{t.label}</button>
          ))}
        </div>
      ))}
      {groups.map((g, i) => (
        <button key={g.id} type="button" ref={(el) => { names.current[i] = el; }} className={open === g.id ? "pl-con-name on" : "pl-con-name"} aria-expanded={open === g.id}
          onClick={() => onOpen(open === g.id ? null : g.id)}>{g.title}</button>
      ))}
    </nav>
  );
}
