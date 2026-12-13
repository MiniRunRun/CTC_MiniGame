// Haze garden: every panel is part of one white frame around the view (owner, 2026-12-13: "all panels joined, forming a
// frame"). A thin band runs along the screen's edges; each panel is a place where it gets thicker, with rounded corners
// inside and out. The panels themselves draw no box. The outline is worked out from where the panels stand, only when one
// of them changes (or says so while it moves: `reframe`).
import { useEffect, useRef } from "react";

const BAND = 14, NEAR = 40, SLOT = 38, R = 20; // px: the band; a panel this near an edge grows to it; gaps narrower than SLOT close; corners
const PANELS = ".pl-axes, .pl-strip .pl-plants-body, .pl-menu .pl-pull-row, .pl-menu .pl-pull-item, .pl-dial2, .pl-dial-name, .pl-grow, .pl-bar-span, .pl-dock > *, .pl-tip";
type Box = [x0: number, y0: number, x1: number, y1: number];
type P = [number, number];

let repaint: (() => void) | null = null;
/** A panel that moves by itself (the bar, the menu) calls this on each step. */
export const reframe = () => repaint?.();

/** The outlines of what the boxes leave free, as a path with rounded corners. */
function holes(boxes: Box[], w: number, h: number) {
  const cuts = (a: number, b: number, end: number) => [...new Set([0, end, ...boxes.flatMap((q) => [q[a], q[b]])])].sort((m, n) => m - n);
  const xs = cuts(0, 2, w), ys = cuts(1, 3, h);
  const free = ys.slice(1).map((y1, j) => xs.slice(1).map((x1, i) => !boxes.some((q) => q[0] <= xs[i] && q[2] >= x1 && q[1] <= ys[j] && q[3] >= y1)));
  const isFree = (i: number, j: number) => !!free[j]?.[i];
  const next = new Map<string, P[]>(); // from a corner of the grid to the next one, the free side always on the right
  const edge = (a: P, b: P) => { const k = a.join(); next.set(k, [...(next.get(k) ?? []), b]); };
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (!isFree(i, j)) continue;
    if (!isFree(i, j - 1)) edge([i, j], [i + 1, j]);
    if (!isFree(i + 1, j)) edge([i + 1, j], [i + 1, j + 1]);
    if (!isFree(i, j + 1)) edge([i + 1, j + 1], [i, j + 1]);
    if (!isFree(i - 1, j)) edge([i, j + 1], [i, j]);
  }
  let d = "";
  while (next.size) {
    const start = next.keys().next().value!;
    const loop: P[] = [];
    for (let k: string = start; next.has(k);) {
      const to = next.get(k)!, p = to.pop()!;
      if (!to.length) next.delete(k);
      loop.push([xs[p[0]], ys[p[1]]]);
      k = p.join();
    }
    const at = (i: number) => loop[(i + loop.length) % loop.length];
    const corners = loop.filter((p, i) => { const a = at(i - 1), b = at(i + 1); return (b[0] - p[0]) * (p[1] - a[1]) !== (b[1] - p[1]) * (p[0] - a[0]); });
    const n = corners.length;
    corners.forEach((p, i) => {
      const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(R, la / 2, lb / 2);
      const to = (q: P, l: number) => `${(p[0] + ((q[0] - p[0]) / l) * r).toFixed(1)} ${(p[1] + ((q[1] - p[1]) / l) * r).toFixed(1)}`;
      d += `${i ? "L" : "M"}${to(a, la)}Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${to(b, lb)}`;
    });
    d += "Z";
  }
  return d;
}

export function GardenFrame() {
  const svg = useRef<SVGSVGElement>(null), path = useRef<SVGPathElement>(null), clip = useRef<SVGPathElement>(null), tint = useRef<SVGRectElement>(null);
  useEffect(() => {
    const stage = svg.current!.parentElement!;
    let frame = 0, last = "";
    const sizes = new ResizeObserver(() => later());
    const paint = () => {
      const s = stage.getBoundingClientRect(), w = s.width, h = s.height;
      const boxes: Box[] = [];
      for (const el of stage.querySelectorAll<HTMLElement>(PANELS)) {
        const q = el.getBoundingClientRect();
        if (q.width < 2 || q.height < 2 || el.style.visibility === "hidden") continue;
        const b: Box = [q.left - s.left, q.top - s.top, q.right - s.left, q.bottom - s.top].map(Math.round) as Box;
        if (b[0] < NEAR) b[0] = 0;
        if (b[1] < NEAR) b[1] = 0;
        if (b[2] > w - NEAR) b[2] = w;
        if (b[3] > h - NEAR) b[3] = h;
        boxes.push(b);
        // the dial's name stands on a pale blue part of the frame, its rounded foot included
        if (el.className === "pl-dial-name") Object.entries({ x: b[0], y: b[1], width: b[2] - b[0] + R, height: b[3] - b[1] }).forEach(([k, v]) => tint.current?.setAttribute(k, `${v}`));
      }
      // close the narrow slots between two panels beside or over each other
      const fill: Box[] = [];
      for (const a of boxes) for (const b of boxes) {
        const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[2], b[2]), y0 = Math.max(a[1], b[1]), y1 = Math.min(a[3], b[3]);
        if (x1 > x0 && b[1] > a[3] && b[1] - a[3] < SLOT) fill.push([x0, a[3], x1, b[1]]);
        if (y1 > y0 && b[0] > a[2] && b[0] - a[2] < SLOT) fill.push([a[2], y0, b[0], y1]);
      }
      const band: Box[] = [[0, 0, w, BAND], [0, h - BAND, w, h], [0, 0, BAND, h], [w - BAND, 0, w, h]];
      const d = `M0 0H${w}V${h}H0Z${holes([...boxes, ...fill, ...band], w, h)}`;
      if (d === last) return;
      last = d;
      path.current?.setAttribute("d", d);
      clip.current?.setAttribute("d", d);
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; watch(); paint(); }); };
    const watch = () => { for (const el of stage.querySelectorAll(PANELS)) sizes.observe(el); };
    const changes = new MutationObserver(later);
    changes.observe(stage, { childList: true, subtree: true });
    sizes.observe(stage);
    repaint = paint;
    later();
    return () => { cancelAnimationFrame(frame); sizes.disconnect(); changes.disconnect(); if (repaint === paint) repaint = null; };
  }, []);
  return <svg ref={svg} className="pl-frame" aria-hidden><clipPath id="pl-frame-clip"><path ref={clip} clipRule="evenodd" /></clipPath>
    <path ref={path} fillRule="evenodd" />
    <rect ref={tint} className="pl-frame-tint" clipPath="url(#pl-frame-clip)" />
  </svg>;
}
