// The menu, top right in the garden and the editor: three bars, and on a click its entries are pulled out of the button
// sideways, one out of the other, each joined to the next by a small neck like the garden bar's CARE · PLANT · BUILD
// (owner, 2026-12-13). In the editor sideways; in the garden (`bubbles`) downward: every entry is a bubble of its own below
// the white frame, stuck to the one above it, like the garden bar's tools (owner, same day).
// One after the other (owner, same day): an entry slides out from under the one before it at that one's length, then
// stretches to its own, then its word comes in, and only then the next one starts. One clock outside React, running only while something moves.
import { Children, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { reframe } from "./PanelFrame";
import menuLine from "./figma/menu-line.svg";

const GAP = 12, OUT = 0.2, LONG = 0.13, STEP = OUT + LONG + 0.04, BACK = 2.2;
// ^ px between two pieces; seconds to slide out, to stretch, until the next one starts; closing is this much quicker
/** The garden's bubbles, px: height, corners, between two of them, their least width, from the column to the screen's white band. */
const TALL = 40, ROUND = 17, AIR = 9, LEAST = 92, SIDE = 13;
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (6 * x - 15) + 10); };

/** From a piece ending at `a` to the next one starting at `b`, around the line `m`. */
function link(a: number, b: number, m: number) {
  const s = 6, c = Math.min(8, (b - a) / 2), p = (u: number, v: number) => `${u} ${v}`;
  return `M${p(a - 1, m - s - c)}Q${p(a, m - s)} ${p(a + c, m - s)}L${p(b - c, m - s)}Q${p(b, m - s)} ${p(b + 1, m - s - c)}L${p(b + 1, m + s + c)}Q${p(b, m + s)} ${p(b - c, m + s)}L${p(a + c, m + s)}Q${p(a, m + s)} ${p(a - 1, m + s + c)}Z`;
}

/** The garden's bubble, and the neck above it: wide at both ends, pinched in the middle, like stretched gum. Both run the same
 *  way round, so nothing shows where they overlap. */
const bubble = (x: number, y: number, w: number, h: number) => { const c = Math.min(ROUND, w / 2, h / 2), a = (dx: number, dy: number) => `a${c} ${c} 0 0 0 ${dx} ${dy}`;
  return `M${x + c} ${y}${a(-c, c)}v${h - 2 * c}${a(c, c)}h${w - 2 * c}${a(c, -c)}v${2 * c - h}${a(-c, -c)}Z`; };
const gum = (a: number, b: number, m: number) => { const s = 8, e = 22, y = (a + b) / 2;
  return `M${m - e} ${a - 1}Q${m - s} ${a} ${m - s} ${y}Q${m - s} ${b} ${m - e} ${b + 1}H${m + e}Q${m + s} ${b} ${m + s} ${y}Q${m + s} ${a} ${m + e} ${a - 1}Z`; };

export function PullMenu({ open, onOpen, bubbles: down = false, children, extra }: {
  open: boolean; onOpen: (open: boolean) => void; bubbles?: boolean; children: ReactNode; extra?: ReactNode;
}) {
  const items = Children.toArray(children), n = items.length;
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), path = useRef<SVGPathElement>(null);
  const pieces = useRef<(HTMLDivElement | null)[]>([]), more = useRef<HTMLDivElement>(null);
  const clock = useRef(0), base = useRef<HTMLDivElement>(null), neck = useRef<SVGSVGElement>(null);

  const paint = () => {
    const b = button.current;
    if (!b) return;
    const W = b.offsetWidth, H = b.offsetHeight, list = pieces.current.slice(0, n).filter((p): p is HTMLDivElement => !!p);
    // across: to the left of the button, read from left to right, so the last entry comes out first
    const order = down ? list : [...list].reverse();
    for (const p of list) p.style.width = ""; // their own widths, to measure
    const own = order.map((p) => p.offsetWidth), widest = Math.max(LEAST, ...own);
    let at = down ? H : 0, d = "", long = W; // the far edge and the length of the piece before: first the button's own
    const mid = W - SIDE - widest / 2; // the middle of the bubbles; the white round the button grows until it holds them
    if (base.current) base.current.style.width = `${W + (widest + 2 * SIDE - W) * ease(clock.current / OUT)}px`;
    order.forEach((p, k) => {
      const t = clock.current - k * STEP, out = ease(t / OUT), w = long + ((down ? widest : own[k]) - long) * ease((t - OUT) / LONG);
      const gap = (down ? AIR : GAP) * out, h = down ? TALL : H, far = at + gap + (down ? h : w) * out;
      p.style.translate = down ? `${mid - w / 2}px ${far - h}px` : `${-far}px 0px`;
      p.style.width = `${w}px`;
      p.style.height = `${h}px`;
      p.style.visibility = t > 0 ? "" : "hidden";
      p.style.zIndex = `${-k - 1}`;
      p.classList.toggle("bare", t < OUT + LONG - 0.001); // its word comes last
      if (t > 0 && down) d += bubble(mid - w / 2, far - h, w, h);
      if (t > 0 && gap > 1) d += down ? gum(at, at + gap, mid) : link(-at - gap, -at, H / 2);
      if (t > 0) { at = far; long = w; }
    });
    if (down && neck.current) neck.current.style.clipPath = `inset(${H - 1}px -900px -900px -900px)`; // they come out from behind the frame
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
    <div className={down ? "pl-pull down" : "pl-pull"} ref={root}>
      <div className="pl-pull-row">
        {down && <div className="pl-pull-base" ref={base} />}
        <svg className="pl-pull-necks" ref={neck} width={1} height={1} aria-hidden><path ref={path} /></svg>
        <button type="button" ref={button} className="ed-menu" aria-label="Menu" aria-expanded={open} onClick={() => onOpen(!open)}>
          <img src={menuLine} alt="" /><img src={menuLine} alt="" /><img src={menuLine} alt="" />
        </button>
        {items.map((c, i) => <div key={i} className="pl-pull-item" inert={!open} ref={(el) => { pieces.current[i] = el; }}>{c}</div>)}
      </div>
      {open && extra && <div className="ed-menu-list pl-pull-more" ref={more}>{extra}</div>}
    </div>
  );
}
