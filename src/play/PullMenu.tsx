// The menu, top right in the garden and the editor: three bars, and on a click its entries are pulled out of the button
// sideways, one out of the other, each joined to the next by a small neck like the garden bar's CARE · PLANT · BUILD
// (owner, 2026-12-13). With no room for the row beside what stands in the top line (`beside`), they are pulled out downward;
// without `beside` always sideways (the editor: owner, same day).
// One after the other (owner, same day): an entry slides out from under the one before it at that one's length, then
// stretches to its own, then its word comes in, and only then the next one starts. One clock outside React, running only while something moves.
import { Children, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { reframe } from "./PanelFrame";
import menuLine from "./figma/menu-line.svg";

const GAP = 12, OUT = 0.2, LONG = 0.13, STEP = OUT + LONG + 0.04, BACK = 2.2, NEAR = 3, HEAD = 4, FOOT = 12; // px between two pieces; seconds to slide out, to stretch, until the next one starts; closing is this much quicker
// In the garden (owner, 2026-12-13): sideways NEAR px between two entries; downward the words are the lines of one text, at
// the leading of all other text, with HEAD px over the first and FOOT px under the last.
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };

/** From a piece ending at `a` to the next one starting at `b`, around the line `m`. `down`: the same, turned by 90°. */
function link(a: number, b: number, m: number, down: boolean) {
  const s = 6, c = Math.min(8, (b - a) / 2), p = (u: number, v: number) => (down ? `${v} ${u}` : `${u} ${v}`);
  return `M${p(a - 1, m - s - c)}Q${p(a, m - s)} ${p(a + c, m - s)}L${p(b - c, m - s)}Q${p(b, m - s)} ${p(b + 1, m - s - c)}L${p(b + 1, m + s + c)}Q${p(b, m + s)} ${p(b - c, m + s)}L${p(a + c, m + s)}Q${p(a, m + s)} ${p(a - 1, m + s + c)}Z`;
}

export function PullMenu({ open, onOpen, beside, children, extra }: {
  open: boolean; onOpen: (open: boolean) => void; beside?: string; children: ReactNode; extra?: ReactNode;
}) {
  const items = Children.toArray(children), n = items.length;
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), path = useRef<SVGPathElement>(null);
  const pieces = useRef<(HTMLDivElement | null)[]>([]), more = useRef<HTMLDivElement>(null);
  const clock = useRef(0), [down, setDown] = useState(false);

  const paint = () => {
    const b = button.current;
    if (!b) return;
    root.current!.classList.toggle("down", down);
    const laid = !!root.current!.closest(".laid"), lines = down && laid, W = b.offsetWidth, H = b.offsetHeight, list = pieces.current.slice(0, n).filter((p): p is HTMLDivElement => !!p);
    // across: to the left of the button, read from left to right, so the last entry comes out first
    const order = down ? list : [...list].reverse();
    for (const p of list) p.style.width = ""; // their own widths, to measure
    const own = order.map((p) => p.offsetWidth), widest = Math.max(...own);
    const line = lines ? parseFloat(getComputedStyle(list[0].firstElementChild!).lineHeight) || 13 : H;
    let at = down ? H : 0, d = "", long = W; // the far edge and the length of the piece before: first the button's own
    order.forEach((p, k) => {
      const t = clock.current - k * STEP, out = ease(t / OUT), w = long + ((down ? widest : own[k]) - long) * ease((t - OUT) / LONG);
      const head = lines && !k ? HEAD : 0, foot = lines && k === n - 1 ? FOOT : 0;
      const gap = (lines ? 0 : laid ? NEAR : GAP) * out, h = H + (line + head + foot - H) * out, far = at + gap + (down ? h : w) * out;
      p.style.translate = down ? `${W - w}px ${far - h}px` : `${-far}px 0px`;
      p.style.width = `${w}px`;
      p.style.height = `${h}px`;
      p.style.padding = `${head * out}px 0 ${foot * out}px`;
      p.style.visibility = t > 0 ? "" : "hidden";
      p.style.zIndex = `${-k - 1}`;
      p.classList.toggle("bare", t < OUT + LONG - 0.001); // its word comes last
      if (t > 0 && gap > 1) d += down ? link(at, at + gap, W / 2, true) : link(-at - gap, -at, H / 2, false);
      if (t > 0) { at = far; long = w; }
    });
    path.current?.setAttribute("d", d);
    if (more.current) {
      more.current.style.top = `${(down ? at : H) + 8}px`;
      more.current.classList.toggle("wait", clock.current < STEP * n - 0.05);
    }
    reframe();
  };
  const latest = useRef(paint);
  latest.current = paint;
  useLayoutEffect(paint); // an entry's words may have changed

  useLayoutEffect(() => {
    if (!open) return;
    const measure = () => {
      if (!beside) { setDown(false); latest.current(); return; }
      root.current!.classList.remove("down"); // as wide as they are sideways
      const left = button.current!.getBoundingClientRect().left, screen = root.current!.closest(".pl-screen, .ed") ?? document;
      const edge = Math.max(0, ...[...screen.querySelectorAll(beside)].map((el) => el.getBoundingClientRect().right));
      const need = pieces.current.slice(0, n).reduce((sum, p) => { if (!p) return sum; p.style.width = ""; return sum + p.offsetWidth + (root.current!.closest(".laid") ? NEAR : GAP); }, 0);
      setDown(need > left - edge - 8);
      latest.current();
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [open, beside, n]);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, end = STEP * n;
    let last = performance.now(), frame = 0;
    const tick = (now: number) => {
      const dt = still ? 9 : Math.min(0.1, (now - last) / 1000), c = Math.min(end, clock.current);
      last = now;
      clock.current = open ? Math.min(end, c + dt) : Math.max(0, c - dt * BACK);
      latest.current();
      if (clock.current !== (open ? end : 0)) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, n]);

  const close = useRef(onOpen);
  close.current = onOpen;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) close.current(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div className="pl-pull" ref={root}>
      <div className="pl-pull-row">
        <svg className="pl-pull-necks" width={1} height={1} aria-hidden><path ref={path} /></svg>
        <button type="button" ref={button} className="ed-menu" aria-label="Menu" aria-expanded={open} onClick={() => onOpen(!open)}>
          <img src={menuLine} alt="" /><img src={menuLine} alt="" /><img src={menuLine} alt="" />
        </button>
        {items.map((c, i) => <div key={i} className="pl-pull-item" inert={!open} ref={(el) => { pieces.current[i] = el; }}>{c}</div>)}
      </div>
      {open && extra && <div className="ed-menu-list pl-pull-more" ref={more}>{extra}</div>}
    </div>
  );
}
