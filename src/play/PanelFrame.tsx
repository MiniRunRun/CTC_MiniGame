// Haze, the garden, Construct and the editor: every panel is part of one white frame around the view (owner, 2026-12-13: "all panels joined, forming a
// frame"). A thin band runs along the screen's edges; each panel is a place where it gets thicker, with rounded corners
// inside and out. The panels themselves draw no box. The outline is worked out from where the panels stand, only when one
// of them changes (or says so while it moves: `reframe`).
import { useEffect, useRef } from "react";
import { useSmall } from "./small";

export const BAND = 14; // px. Not the words' margin, which is --m (owner, 2026-12-14: only the words came nearer to the edge)
const NEAR = 40, SLOT = 38, R = 20, SNAP = 12; // px: the band; a panel this near an edge grows to it; gaps narrower than SLOT close; corners; edges this close line up
const PANELS = ".pl-axes, .pl-strip .pl-plants-body, .pl-menu .pl-pull-row, .pl-menu .pl-pull-base, .pl-dial2, .pl-dial-name, .pl-grow, .pl-bar-span, .pl-dock > *, .pl-tip"
  // Construct
  + ", .pl-top > *, .pl-arrow:not(:disabled), .pl-help, .pl-walk button, .pl-walk-go, .pl-fold"
  // the editor on a small screen: one sheet with two names on top (haze.css)
  + ", .ed-sheet"
  // the Gallery and a plant's own page in it, which has no header (owner, 2026-12-14)
  + ", .pl-gal-top > *, .pl-one-all";
/** The editor (owner, 2026-12-13: "a frame like the garden's, but keep the curves there are now"): its columns stay pieces on
 *  top of each other, titles standing on them, joined by a thin neck each. They are drawn as they stand: no gap closes. */
const ALONE = ".ed-tiles, .ed-drawer-body, .ed-drawer-tab, .ed-name, .ed-save, .ed-undo";
const WIDE = ".ed-panel > .ed-head, .ed-panel.left .ed-fold, .ed-panel.right > .ed-body", TITLES = ".ed-panel .ed-tab";
const ALL = `${PANELS}, ${ALONE}, ${WIDE}, ${TITLES}`, NECK = 44, ROOM = 12; // px: a neck's width; white round the name and Save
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
      // a thin slot ends in a half circle
      const turn = r < R / 2 ? `A${r.toFixed(1)} ${r.toFixed(1)} 0 0 ${(p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) > 0 ? 1 : 0} ` : `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} `;
      d += `${i ? "L" : "M"}${to(a, la)}${turn}${to(b, lb)}`;
    });
    d += "Z";
  }
  return d;
}

/** `under`: its glow lies under what the page shows, only its white over it: what is stuck to the frame (the Gallery's cards and
 *  plants) has no shade where the two meet (owner, 2026-12-14). */
export function PanelFrame({ under = false }: { under?: boolean }) {
  const glow = useRef<SVGPathElement>(null);
  const svg = useRef<SVGSVGElement>(null), path = useRef<SVGPathElement>(null);
  useEffect(() => {
    const stage = svg.current!.parentElement!, root = stage.closest(".pl-app")!;
    let frame = 0, last = "";
    const sizes = new ResizeObserver(() => later());
    const paint = () => {
      const s = stage.getBoundingClientRect(), w = s.width, h = s.height;
      const boxes: Box[] = [], fine: Box[] = []; // fine: the editor's columns
      const at = (el: Element): Box => { const q = el.getBoundingClientRect(); return [q.left - s.left, q.top - s.top, q.right - s.left, q.bottom - s.top].map(Math.round) as Box; };
      const toEdge = (b: Box) => {
        if (b[0] < NEAR) b[0] = 0;
        if (b[1] < NEAR) b[1] = 0;
        if (b[2] > w - NEAR) b[2] = w;
        if (b[3] > h - NEAR) b[3] = h;
        return b;
      };
      const keep = stage.parentElement?.dataset.keep; // walking (Walk.tsx): only these are on the screen
      for (const el of root.querySelectorAll<HTMLElement>(`${PANELS}, ${ALONE}`)) {
        if (keep && !el.matches(keep)) continue;
        const b = at(el);
        if (b[2] - b[0] < 2 || b[3] - b[1] < 2 || el.style.visibility === "hidden") continue;
        if (el.matches(".ed-name, .ed-save, .ed-undo")) { b[0] -= ROOM; b[1] -= ROOM; b[2] += ROOM; b[3] += ROOM; }
        if (el.matches(".ed-tiles")) b[3] = at(root.querySelector(".ed-panel.left > .ed-head")!)[1]; // stands on the column
        boxes.push(toEdge(b));
      }
      // A small screen's editor (owner, 2026-12-14: "bring the web version's joins in"): the shown column's pieces too, as far
      // as they can be seen in its scrolling sheet; they slide under the two names at its top, which they hang from.
      const sheet = root.classList.contains("small"), shown = sheet ? [...root.querySelectorAll<HTMLElement>(".ed-panel")].find((p) => p.offsetHeight > 0) : null;
      const seen = shown ? at(shown) : null, names = sheet ? root.querySelector(".ed-sheet") : null;
      const clip = (b: Box): Box | null => { if (!seen) return b; const c: Box = [b[0], Math.max(b[1], seen[1]), b[2], Math.min(b[3], seen[3])]; return c[3] - c[1] < 1 ? null : c; };
      const mine = (el: Element) => !sheet || (!!shown && shown.contains(el));
      for (const el of root.querySelectorAll(WIDE)) {
        if (!mine(el)) continue;
        const cut = clip(at(el));
        if (!cut) continue;
        const b = toEdge(cut), tall = b[3] - b[1];
        if (tall < 1) continue;
        const full = Number((el as HTMLElement).dataset.full); // set while it folds (Sec): its open height
        if (full) { // it draws in to its title from the first step on, and is as narrow before it gets thin: never a strip
          const t = at(el.previousElementSibling!), k = Math.min(1, Math.max(0, (tall - 14) / Math.max(1, full - 14))), o = k * k * (3 - 2 * k);
          b[0] = Math.round(t[0] + (b[0] - t[0]) * o); b[2] = Math.round(t[2] + (b[2] - t[2]) * o);
        }
        fine.push(b);
      }
      for (const el of root.querySelectorAll(TITLES)) { if (!mine(el)) continue; const b = clip(at(el)); if (b) fine.push(b); }
      for (const column of root.querySelectorAll(".ed-panel")) {
        if (!mine(column)) continue;
        const parts = [...column.children].filter((el) => (el as HTMLElement).offsetHeight > 0).map(at);
        if (names && parts.length) parts.unshift(at(names)); // the first piece hangs from the names
        parts.slice(1).forEach((b, i) => { const a = parts[i], m = Math.round((b[0] + b[2]) / 2), n = clip([m - NECK / 2, a[3], m + NECK / 2, b[1]]); if (b[1] > a[3] && n) fine.push(n); });
      }
      // edges almost in line with a farther one move out to it: no tiny steps
      for (const b of boxes) for (const q of boxes) {
        if (b[0] > q[0] && b[0] - q[0] < SNAP) b[0] = q[0];
        if (b[1] > q[1] && b[1] - q[1] < SNAP) b[1] = q[1];
        if (b[2] < q[2] && q[2] - b[2] < SNAP) b[2] = q[2];
        if (b[3] < q[3] && q[3] - b[3] < SNAP) b[3] = q[3];
      }
      // close the narrow slots between two panels beside or over each other
      const fill: Box[] = [];
      for (const a of boxes) for (const b of boxes) {
        const x0 = Math.max(a[0], b[0]), x1 = Math.min(a[2], b[2]), y0 = Math.max(a[1], b[1]), y1 = Math.min(a[3], b[3]);
        if (x1 > x0 && b[1] > a[3] && b[1] - a[3] < SLOT) fill.push([x0, a[3], x1, b[1]]);
        if (y1 > y0 && b[0] > a[2] && b[0] - a[2] < SLOT) fill.push([a[2], y0, b[0], y1]);
      }
      const band: Box[] = [[0, 0, w, BAND], [0, h - BAND, w, h], [0, 0, BAND, h], [w - BAND, 0, w, h]];
      const d = `M0 0H${w}V${h}H0Z${holes([...boxes, ...fine, ...fill, ...band], w, h)}`;
      if (d !== last) { path.current?.setAttribute("d", last = d); glow.current?.setAttribute("d", d); }
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; watch(); paint(); }); };
    const watch = () => { for (const el of root.querySelectorAll(ALL)) sizes.observe(el); };
    const changes = new MutationObserver(later);
    changes.observe(root, { childList: true, subtree: true });
    const turned = useSmall.subscribe(later); // the panels were put away or came back

    // panels that slide or unfold with CSS: follow them until they stand
    let until = 0, following = 0;
    const follow = () => { paint(); following = performance.now() < until ? requestAnimationFrame(follow) : 0; };
    const moving = (e: Event) => {
      const name = (e as TransitionEvent).propertyName, el = e.target as Element;
      if (name && !/^(translate|transform|height|width|top|bottom|grid-template-rows|--drawer)$/.test(name)) return;
      if (name === "transform" || !(el.matches(ALL) || el.querySelector(ALL))) return;
      until = performance.now() + (name === "--drawer" ? 2000 : 900);
      if (!following) following = requestAnimationFrame(follow);
    };
    for (const t of ["transitionrun", "transitionend", "animationstart", "animationend"]) root.addEventListener(t, moving);
    const scrolled = (e: Event) => { if ((e.target as Element).matches?.(".ed-panel")) later(); }; // the small editor's sheet
    root.addEventListener("scroll", scrolled, true);
    sizes.observe(stage);
    repaint = paint;
    later();
    return () => {
      for (const t of ["transitionrun", "transitionend", "animationstart", "animationend"]) root.removeEventListener(t, moving);
      root.removeEventListener("scroll", scrolled, true);
      turned(); cancelAnimationFrame(following); cancelAnimationFrame(frame); sizes.disconnect(); changes.disconnect(); if (repaint === paint) repaint = null; };
  }, []);
  return <>
    {under && <svg className="pl-frame glow" aria-hidden><path ref={glow} fillRule="evenodd" /></svg>}
    <svg ref={svg} className={under ? "pl-frame plain" : "pl-frame"} aria-hidden><path ref={path} fillRule="evenodd" /></svg>
  </>;
}
