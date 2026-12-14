// The menu, top right in the garden and the editor: three bars, and on a click its entries are pulled out of the button
// sideways, one out of the other, each joined to the next by a small neck like the garden bar's CARE · PLANT · BUILD
// (owner, 2026-12-13). In Haze (`bubbles`) every entry is a bubble of its own in a row from the white round the button
// to the strip along the top (your flowers; in the editor Classification), stuck to both and to each other (owner, same day): the strip gives way, or the bubbles get longer,
// so the chain always reaches. Where a screen is too narrow for that, the bubbles hang down from the button instead.
// One after the other, but in one movement (owner, same day): each swells out of the one before it, the next one starting
// before it is done, so nothing stops on the way; the pace is that of the whole: very slow, fast, very slow. One clock
// outside React, running only while something moves.
import { Children, useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { reframe } from "./PanelFrame";
import menuLine from "./figma/menu-line.svg";

const GAP = 12, TIME = 1.8, BACK = 1.4, NEXT = 0.65; // px between two pieces; seconds for all of them; closing is this much quicker; how far one is when the next one starts
/** The garden's bubbles, px: height, corners, between two of them. Hanging down: their least width, to the screen's white band.
 *  In a row: the line they stand on, how tall the white at the button gets, how much longer one may get, what the strip keeps. */
const TALL = 40, ROUND = 17, AIR = 9, LEAST = 92, SIDE = 13, LINE = 33, LOW = 36, BASE = 69, MORE = 40, KEEP = 150;
/** Very slow at both ends, fast in between. */
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x < 0.5 ? 8 * x ** 4 : 1 - 8 * (1 - x) ** 4; };

/** From a piece ending at `a` to the next one starting at `b`, around the line `m`. */
function link(a: number, b: number, m: number) {
  const s = 6, c = Math.min(8, (b - a) / 2), p = (u: number, v: number) => `${u} ${v}`;
  return `M${p(a - 1, m - s - c)}Q${p(a, m - s)} ${p(a + c, m - s)}L${p(b - c, m - s)}Q${p(b, m - s)} ${p(b + 1, m - s - c)}L${p(b + 1, m + s + c)}Q${p(b, m + s)} ${p(b - c, m + s)}L${p(a + c, m + s)}Q${p(a, m + s)} ${p(a - 1, m + s + c)}Z`;
}

/** The garden's bubble, and the neck above it: wide at both ends, pinched in the middle, like stretched gum. Both run the same
 *  way round, so nothing shows where they overlap. */
export const bubble = (x: number, y: number, w: number, h: number) => { const c = Math.min(ROUND, w / 2, h / 2), a = (dx: number, dy: number) => `a${c} ${c} 0 0 0 ${dx} ${dy}`;
  return `M${x + c} ${y}${a(-c, c)}v${h - 2 * c}${a(c, c)}h${w - 2 * c}${a(c, -c)}v${2 * c - h}${a(-c, -c)}Z`; };
export const gum = (a: number, b: number, m: number, s = 8) => { const e = s + 14, y = (a + b) / 2;
  return `M${m - e} ${a - 1}Q${m - s} ${a} ${m - s} ${y}Q${m - s} ${b} ${m - e} ${b + 1}H${m + e}Q${m + s} ${b} ${m + s} ${y}Q${m + s} ${a} ${m + e} ${a - 1}Z`; };

/** The same neck between two bubbles in a row: it leaves their round ends (ROUND) where they slope by 45°, so there is no edge
 *  between them. `k`: how far it has formed. */
const gumAcross = (a: number, b: number, m: number, k = 1) => { const s = 6 * k, e = 12 * k, x = (a + b) / 2, c = Math.min(1, (b - a) / 2); // b - a < 0: they still overlap
  return `M${a - 5} ${m - e}V${m + e}Q${a + c} ${m + s} ${x} ${m + s}Q${b - c} ${m + s} ${b + 5} ${m + e}V${m - e}Q${b - c} ${m - s} ${x} ${m - s}Q${a + c} ${m - s} ${a - 5} ${m - e}Z`; };

/** One piece coming out: soft at both ends, and two that overlap keep the same speed between them. */
const swell = (t: number) => (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, t)))) / 2;

export function PullMenu({ open, onOpen, bubbles = false, children, extra }: {
  open: boolean; onOpen: (open: boolean) => void; bubbles?: boolean; children: ReactNode; extra?: ReactNode;
}) {
  const items = Children.toArray(children), n = items.length;
  const root = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), path = useRef<SVGPathElement>(null);
  const pieces = useRef<(HTMLDivElement | null)[]>([]), more = useRef<HTMLDivElement>(null);
  const clock = useRef(0), base = useRef<HTMLDivElement>(null), neck = useRef<SVGSVGElement>(null);

  const paint = () => {
    const b = button.current;
    if (!b) return;
    const out = ease(clock.current / TIME);
    const W = b.offsetWidth, H = b.offsetHeight, list = pieces.current.slice(0, n).filter((p): p is HTMLDivElement => !!p);
    const strip = bubbles ? root.current!.closest(".laid")?.querySelector<HTMLElement>(".pl-strip") : null, grow = strip?.parentElement?.querySelector<HTMLElement>(".pl-grow");
    // the editor's Classification is drawn zoomed (`z`); pulled up, it is out of reach
    const drawer = bubbles ? root.current!.closest(".whole")?.querySelector<HTMLElement>(".ed-drawer-body") : null, z = drawer ? drawer.getBoundingClientRect().width / drawer.offsetWidth : 1;
    for (const el of [strip, grow]) if (el) { el.style.width = el.style.maxWidth = el.style.marginLeft = ""; }
    if (drawer) drawer.style.marginRight = "";
    const top = bubbles ? root.current!.closest(".pl-top") : null; // Construct: nothing to reach, always out to the left (owner, 2026-12-14)
    for (const p of list) p.style.width = ""; // their own widths, to measure
    let own = list.map((p) => p.offsetWidth), reach = 0, give = 0, down = bubbles;
    const beside = strip ?? drawer, up = !!drawer && drawer.getBoundingClientRect().bottom < 10;
    if (up) { down = false; reach = 900; }
    else if (top) {
      reach = own.reduce((m, w) => m + w, 0) + (n + 3) * AIR;
      down = false;
    } else if (beside) {
      const q = beside.getBoundingClientRect(), x = b.getBoundingClientRect().left, free = x - q.right, need = own.reduce((m, w) => m + w, 0) + (n + 1) * AIR;
      const longer = Math.min(MORE, Math.max(0, (free - need) / n));
      reach = need + n * longer;
      if (x - reach >= q.left + KEEP) {
        down = false;
        own = own.map((w) => w + longer);
        give = (reach - free) * out;
        if (give && drawer) drawer.style.marginRight = `${give / z}px`;
        if (give && strip) { strip.style.maxWidth = "none"; strip.style.width = `${q.width - give}px`; strip.style.marginLeft = `${-give / 2}px`; }
        const g = grow?.getBoundingClientRect(), over = g ? g.right + 24 - (q.right - give) : 0;
        if (grow && give > 0 && over > 0) grow.style.marginLeft = `${-over}px`; // Grow goes on hanging from the strip
        reach = free + give; // where the strip ends now
      }
    }
    const row = bubbles && !down;
    root.current!.classList.toggle("down", down);
    // across: to the left of the button, read from left to right, so the last entry comes out first
    const order = down ? list : [...list].reverse();
    if (!down) own.reverse();
    const widest = Math.max(LEAST, ...own);
    const gap = bubbles ? AIR : GAP, h = down ? TALL : row ? LOW : H;
    const lead = bubbles ? 0.15 : 0; // first the white round the button gets as tall as they need, or a sliver shows at its corner
    const now = out * (lead + 1 + NEXT * (n - 1)) - lead; // the pieces' own clock: each takes 1 of it
    let at = down ? H : 0, d = "", long = down || !row ? W : 40; // the far edge and the length of the piece before: first the button's own
    const mid = W - SIDE - widest / 2; // the middle of hanging bubbles; the white round the button grows until it holds them
    if (base.current) {
      const t = swell(now / lead + 1);
      base.current.style.width = `${W + (down ? widest + 2 * SIDE - W : 0) * t}px`;
      base.current.style.height = `${H + (row ? BASE - H : 0) * t}px`;
    }
    order.forEach((p, k) => {
      const t = now - k * NEXT, o = swell(t), w = down ? widest : long + (own[k] - long) * o;
      const size = down ? h : w, far = at + (gap + size) * o, apart = far - size - at; // apart: below 0 it is still partly inside the one before
      p.style.translate = down ? `${mid - w / 2}px ${far - h}px` : `${-far}px ${row ? LINE - h / 2 : 0}px`;
      p.style.width = `${w}px`;
      p.style.height = `${h}px`;
      p.style.visibility = t > 0 ? "" : "hidden";
      p.style.zIndex = `${-k - 1}`;
      p.classList.toggle("bare", t < 0.75); // its word comes last
      if (t <= 0) return;
      if (bubbles) d += down ? bubble(mid - w / 2, far - h, w, h) : bubble(-far, LINE - h / 2, w, h);
      if (row) { if (apart > -10) d += gumAcross(-at - apart, -at, LINE); }
      else if (apart > 1) d += down ? gum(at, at + apart, mid) : link(-at - apart, -at, H / 2);
      at = far;
      long = w;
    });
    // the last one sticks to the strip when it comes near
    if (row && at > 0 && reach - at < 2 * AIR) d += gumAcross(-reach, -at, LINE, Math.min(1, 2 - (reach - at) / AIR));
    // they come out from behind the frame, and lay no shade on it
    if (neck.current) neck.current.style.clipPath = down ? `inset(${H - 1}px -900px -900px -900px)` : `inset(-900px 0px -900px ${row ? 1 - reach : -900}px)`;
    path.current?.setAttribute("d", d);
    if (more.current) {
      more.current.style.top = `${(down ? at : row ? BASE : H) + 8}px`;
      more.current.classList.toggle("wait", clock.current < TIME * 0.8);
    }
    reframe();
  };
  const latest = useRef(paint);
  latest.current = paint;
  useLayoutEffect(paint); // an entry's words may have changed

  useEffect(() => {
    if (!bubbles) return;
    const again = () => latest.current();
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [bubbles]);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches, end = TIME;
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
  }, [open]);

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
    <div className={bubbles ? "pl-pull bubbles" : "pl-pull"} ref={root}>
      <div className="pl-pull-row">
        {bubbles && <div className="pl-pull-base" ref={base} />}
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
