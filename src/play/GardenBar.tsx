// The garden's tools in Haze (owner, 2026-12-13): one bar at the foot of the screen, CARE · PLANT · BUILD · CLEAR, its
// pieces joined by small necks. The open one's tools come out of its upper edge as the bubbles of the free-form
// console before it (owner: "take over how the bubbles came out there"): each is born as a small drop, pulls a liquid neck
// out behind it and stays joined by it; its label comes in last. Only the middle one is joined to the bar; the others are
// pulled out of it to both sides, each joined to the one before (owner, same day). Closing plays it backwards. The open piece gets as wide as
// its bubbles need. It keeps to the room between the dial and the panel in the corners, never over or into them (owner, 2026-12-14):
// there it moves over, and where it is too wide its pieces get narrower. All of it runs on one clock per piece, outside React: only while something moves.
import { useEffect, useLayoutEffect, useRef } from "react";
import { reframe } from "./PanelFrame";
import { barSizes, onMotion } from "./motion";
import { useSmall } from "./small";

export interface BarTool { id: string; label: string; hint: string; off?: boolean }
export interface BarGroup { id: string; title: string; tools: BarTool[] }

const EDGE = 16; // px beside the bar on an upright phone
/** Sizes in px; x = 0 is the middle of the bar, y = 0 its upper edge. */
const SLIM = { bubble: 70, name: 84, gap: 14 }, CLEAR = 12; // the narrowest the pieces get; the least space to the corner panels
const H = 48, WIDE_GAP = 26, AIR = 9; // AIR: from a bubble to the next one and to the bar, as in the menu (PullMenu.tsx); bubbles and names: barSizes
const TIME = 0.55, BACK = 1.6, STEP = 0.2; // seconds a bubble takes; closing is this much quicker; one after the other
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };
const grownAt = (t: number) => (t <= 0 ? 0 : 0.2 + 0.8 * ease(t / 0.8));
const f = (x: number, y: number) => `${x.toFixed(2)} ${y.toFixed(2)}`;

/** Half a bubble's width and height and the radius of its corners, as far as it has grown. */
interface Box { w: number; h: number; c: number }
/** A bubble: a rectangle with round corners. */
function box(x: number, y: number, { w, h, c }: Box) {
  const a = (dx: number, dy: number) => `a${c} ${c} 0 0 1 ${f(dx, dy)}`;
  return `M${f(x - w + c, y - h)}H${(x + w - c).toFixed(2)}${a(c, c)}V${(y + h - c).toFixed(2)}${a(-c, c)}H${(x - w + c).toFixed(2)}${a(-c, -c)}V${(y - h + c).toFixed(2)}${a(c, -c)}Z`;
}
/** The neck from the edge at x straight up to the lower side of a bubble at (x, y): wide at both ends, pinched in the middle,
 *  as soft as the ones between the bubbles. Its feet on the wall are always the menu's 44 px (PullMenu.tsx, gum): only its top
 *  keeps to the bubble's flat underside, which a phone's narrow bubbles make short (owner, 2026-12-14: the feet were missing). */
function neck(x: number, y: number, { w, h, c }: Box, pinch: number) {
  const low = y + h, foot = 8, m = low / 2, E = 22, e = Math.max(0, Math.min(E, w - c)), s = Math.min(e, 9 + (E - 9) * (1 - pinch)); // foot: how far it reaches in under the bar
  return `M${f(x - E, foot)}V0Q${f(x - s, 0)} ${f(x - s, m)}Q${f(x - s, low)} ${f(x - e, low - 1)}H${(x + e).toFixed(2)}Q${f(x + s, low)} ${f(x + s, m)}Q${f(x + s, 0)} ${f(x + E, 0)}V${foot}Z`;
}
/** Between two bubbles side by side, at x = a and b, both at y: the menu's neck (PullMenu.tsx, gumAcross; owner, 2026-12-13).
 *  It leaves their round ends where they slope by 45°, so there is no edge between them. */
function bridge(a: number, A: Box, b: number, B: Box, y: number): string {
  if (a > b) return bridge(b, B, a, A, y); // always drawn the same way round, or it would cut a hole where it meets a bubble
  const slope = ({ h, c }: Box) => ({ into: c * 0.293, up: h - c * 0.293 - 1 }), l = slope(A), r = slope(B);
  const p = a + A.w, q = b - B.w, m = (p + q) / 2, thin = Math.min(l.up, r.up) / 2, k = Math.min(1, Math.max(0, (q - p) / 2));
  if (q + r.into <= p + l.into - 2 * Math.max(l.into, r.into)) return ""; // still inside each other: the bubbles alone are one shape
  return `M${f(p - l.into, y - l.up)}Q${f(p + k, y - thin)} ${f(m, y - thin)}Q${f(q - k, y - thin)} ${f(q + r.into, y - r.up)}V${(y + r.up).toFixed(2)}Q${f(q - k, y + thin)} ${f(m, y + thin)}Q${f(p + k, y + thin)} ${f(p - l.into, y + l.up)}Z`;
}
/** The bubble joined to the bar: the middle one. */
const rootOf = (n: number) => Math.floor((n - 1) / 2);
/** Between two pieces of the bar, from x = a on. */
const link = (a: number, gap: number) => {
  const b = a + gap, m = H / 2, s = 6, c = Math.min(9, gap / 2);
  return `M${a - 1} ${m - s - c}Q${a} ${m - s} ${a + c} ${m - s}H${b - c}Q${b} ${m - s} ${b + 1} ${m - s - c}V${m + s + c}Q${b} ${m + s} ${b - c} ${m + s}H${a + c}Q${a} ${m + s} ${a - 1} ${m + s + c}Z`;
};

/** `asking`: the tool that waits for a second press (Clear). */
export function GardenBar({ groups, open, onOpen, active, asking, onTool }: {
  groups: BarGroup[]; open: string | null; onOpen: (id: string | null) => void; active: string | null; asking?: string | null; onTool: (id: string) => void;
}) {
  const path = useRef<SVGPathElement>(null), names = useRef<(HTMLButtonElement | null)[]>([]), boxes = useRef<(HTMLDivElement | null)[]>([]);
  const span = useRef<HTMLElement>(null); // how wide the bar is now, for the frame it is part of
  const clocks = useRef(groups.map(() => 0));
  const end = (i: number) => { const n = groups[i].tools.length, root = roots.current[i] ?? rootOf(n); return TIME + STEP * Math.max(root, n - 1 - root); };
  const room = useRef({ lo: -1e4, hi: 1e4 }), shrunk = useRef(1); // px from the middle of the screen, in the bar's own (zoomed) pixels
  const upright = useRef(false), roots = useRef<number[]>([]); // a small upright screen: the bar has the whole width, and the bubbles too
  const measure = () => {
    const bar = span.current?.parentElement, screen = bar?.closest(".pl-screen");
    if (!bar || !screen) return;
    const { small, tall } = useSmall.getState();
    if ((upright.current = small && tall)) { const half = Math.min(screen.clientWidth / 2 - EDGE, 300); room.current = { lo: -half, hi: half }; bar.style.transform = ""; shrunk.current = 1; return; }
    const o = bar.getBoundingClientRect(), zoom = o.height / H / shrunk.current || 1;
    const left = screen.querySelector(".pl-dial2")?.getBoundingClientRect().right, right = screen.querySelector(".pl-dock > :not(.pl-dock-name)")?.getBoundingClientRect().left;
    room.current = { lo: left ? (left - o.left) / zoom + CLEAR : -1e4, hi: right ? (right - o.left) / zoom - CLEAR : 1e4 };
  };
  const paint = () => {
    const size = barSizes(), { tall: T, corner: C } = size, k = shrunk.current;
    let { lo, hi } = room.current;
    // as wide as it likes, or so much slimmer that its widest group fits: the same for every group, so nothing changes size
    const most = Math.max(...groups.map((g) => g.tools.length)), full = (bubble: number, name: number, gap: number) => Math.max(name, most * (bubble + AIR)) + (groups.length - 1) * (name + gap);
    const ideal = full(size.wide * 2, size.name, WIDE_GAP), least = full(Math.min(SLIM.bubble, size.wide * 2), Math.min(SLIM.name, size.name), SLIM.gap);
    // still too wide at its slimmest (a small window): all of it smaller
    const up = upright.current, small = up ? 1 : Math.min(1, (hi - lo) / least), nav = span.current?.parentElement;
    if (nav && small !== k) { shrunk.current = small; nav.style.transform = small < 1 ? `scale(${small})` : ""; }
    lo /= small; hi /= small;
    const slim = Math.min(1, Math.max(0, (ideal - (hi - lo)) / Math.max(1, ideal - least)));
    const to = (from: number, min: number) => from + (Math.min(min, from) - from) * slim;
    const between = up ? 7 : AIR, W = up ? Math.min(size.wide, ((hi - lo + between) / most - between) / 2) : to(size.wide * 2, SLIM.bubble) / 2;
    const GAP = up ? 12 : to(WIDE_GAP, SLIM.gap), SHUT = up ? (hi - lo - GAP * (groups.length - 1)) / groups.length : to(size.name, SLIM.name), PITCH = W * 2 + between, OUT = AIR + T;
    const sized = (g: number): Box => ({ w: W * g, h: T * g, c: C * g });
    const wide = groups.map((g, i) => up ? SHUT : SHUT + (Math.max(SHUT, g.tools.length * PITCH) - SHUT) * ease(clocks.current[i] / TIME));
    const all = wide.reduce((a, b) => a + b) + GAP * (groups.length - 1);
    let x = Math.max(lo, Math.min(hi - all, -all / 2)), d = "";
    if (span.current) { span.current.style.left = `${x}px`; span.current.style.width = `${all}px`; }
    groups.forEach((g, i) => {
      const name = names.current[i], row = boxes.current[i], clock = clocks.current[i];
      if (name) { name.style.translate = `${x}px 0`; name.style.width = `${wide[i]}px`; }
      if (i < groups.length - 1) d += link(x + wide[i], GAP);
      if (row) {
        row.style.visibility = clock > 0 ? "" : "hidden";
        // upright, the row keeps to the screen and hangs on the bubble that stands over its name
        const n = g.tools.length, mine = x + wide[i] / 2, from = up ? Math.max(lo + W, Math.min(hi - W - (n - 1) * PITCH, mine - ((n - 1) / 2) * PITCH)) : mine - ((n - 1) / 2) * PITCH;
        const root = (roots.current[i] = up ? Math.max(0, Math.min(n - 1, Math.round((mine - from) / PITCH))) : rootOf(n));
        const at = (k: number) => (clock - Math.abs(k - root) * STEP) / TIME;
        const y = -OUT * ease(at(root)), xs: number[] = [];
        xs[root] = from + root * PITCH;
        // from the middle outward: each starts inside the one before it
        for (const s of [1, -1]) for (let k = root + s; k >= 0 && k < n; k += s) xs[k] = xs[k - s] + s * PITCH * ease(at(k));
        [...row.children].forEach((c, k) => {
          const b = c as HTMLElement, t = at(k), grown = grownAt(t), size = sized(grown);
          b.style.translate = `${xs[k] - W}px ${y - T}px`;
          b.style.width = `${W * 2}px`;
          b.style.scale = `${grown}`;
          b.style.zIndex = `${n - Math.abs(k - root)}`;
          b.classList.toggle("bare", t < 0.85); // no label yet
          if (!grown) return;
          d += box(xs[k], y, size); // drawn with its joints: one outline
          if (k === root) d += neck(xs[k], y, size, ease(t));
          else { const inner = k < root ? k + 1 : k - 1; d += bridge(xs[inner], sized(grownAt(at(inner))), xs[k], size, y); }
        });
      }
      x += wide[i] + GAP;
    });
    path.current?.setAttribute("d", d);
    reframe();
  };
  const latest = useRef(paint);
  latest.current = paint;
  useEffect(() => onMotion(() => latest.current()), []);
  useEffect(() => {
    const fit = () => { measure(); latest.current(); };
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  useLayoutEffect(() => { measure(); paint(); }); // React rewrites a button's class when it is picked: put the rest of it back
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
    <nav className="pl-bar" style={{ height: H, transformOrigin: "0 100%" }} aria-label="Tools">
      <i className="pl-bar-span" ref={span} />
      <svg className="pl-bar-necks" width={1} height={H} aria-hidden><path ref={path} /></svg>
      {groups.map((g, i) => (
        <div key={g.id} className="pl-con-tools" ref={(el) => { boxes.current[i] = el; }} inert={open !== g.id}>
          {g.tools.map((t) => (
            <button key={t.id} type="button" data-tool={t.id} className={asking === t.id ? "asking" : active === t.id ? "on" : ""} aria-pressed={active === t.id} disabled={t.off} title={t.hint} onClick={() => onTool(t.id)}>{asking === t.id ? "Sure?" : t.label}</button>
          ))}
        </div>
      ))}
      {groups.map((g, i) => (
        <button key={g.id} type="button" data-group={g.id} ref={(el) => { names.current[i] = el; }} className={open === g.id ? "pl-con-name on" : "pl-con-name"} aria-expanded={open === g.id}
          onClick={() => onOpen(open === g.id ? null : g.id)}>{g.title}</button>
      ))}
    </nav>
  );
}
